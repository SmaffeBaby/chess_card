use database::{Pool, RegistrationNotification};
use lettre::{
    AsyncSmtpTransport, AsyncTransport, Message, Tokio1Executor, message::Mailbox,
    transport::smtp::authentication::Credentials,
};
use std::{env, time::Duration};

struct Mailer {
    transport: AsyncSmtpTransport<Tokio1Executor>,
    from: Mailbox,
    recipient: Mailbox,
}

impl Mailer {
    fn from_env() -> Result<Self, Box<dyn std::error::Error>> {
        let host = env::var("SMTP_HOST")?;
        let secure = env::var("SMTP_SECURE").unwrap_or_else(|_| "true".into());
        let builder = if secure == "true" {
            AsyncSmtpTransport::<Tokio1Executor>::relay(&host)?
        } else {
            // Even when implicit TLS is off, require STARTTLS before sending credentials.
            AsyncSmtpTransport::<Tokio1Executor>::starttls_relay(&host)?
        };
        let port = env::var("SMTP_PORT")
            .unwrap_or_else(|_| if secure == "true" { "465" } else { "587" }.into())
            .parse()?;
        Ok(Self {
            transport: builder
                .port(port)
                .timeout(Some(Duration::from_secs(20)))
                .credentials(Credentials::new(
                    env::var("SMTP_USER")?,
                    env::var("SMTP_PASS")?,
                ))
                .build(),
            from: env::var("SMTP_FROM")?.parse()?,
            recipient: env::var("REGISTRATION_NOTIFY_EMAIL")?.parse()?,
        })
    }
    async fn deliver(&self, registration: &RegistrationNotification) -> bool {
        let message = Message::builder()
            .from(self.from.clone())
            .to(self.recipient.clone())
            .message_id(Some(format!(
                "<registration-{}@chess-card.local>",
                registration.user_id
            )))
            .subject("Chess-Card: новый пользователь")
            .body(notification_text(registration));
        let Ok(message) = message else {
            return false;
        };
        matches!(
            tokio::time::timeout(Duration::from_secs(45), self.transport.send(message)).await,
            Ok(Ok(_))
        )
    }
}

fn notification_text(registration: &RegistrationNotification) -> String {
    format!(
        "В Chess-Card зарегистрировался новый пользователь.\n\nНикнейм: {}\nE-mail: {}\nДата подтверждения: {} UTC\n\nПочта пользователя подтверждена шестизначным кодом.",
        registration.display_name, registration.email, registration.registered_at
    )
}

pub fn start(pool: Option<Pool>) {
    let Some(pool) = pool else {
        return;
    };
    let Ok(mailer) = Mailer::from_env() else {
        tracing::warn!("Registration email notifications are not configured");
        return;
    };
    tokio::spawn(async move {
        let mut interval = tokio::time::interval(Duration::from_secs(10));
        interval.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
        loop {
            interval.tick().await;
            for _ in 0..10 {
                let registration = match database::claim_registration_notification(&pool).await {
                    Ok(Some(registration)) => registration,
                    Ok(None) => break,
                    Err(_) => {
                        tracing::warn!("Registration notification queue unavailable");
                        break;
                    }
                };
                let sent = mailer.deliver(&registration).await;
                if !sent {
                    tracing::warn!("Registration notification delivery failed; queued for retry");
                }
                if database::finish_registration_notification(&pool, &registration.user_id, sent)
                    .await
                    .is_err()
                {
                    tracing::warn!("Could not update registration notification delivery status");
                }
            }
        }
    });
}

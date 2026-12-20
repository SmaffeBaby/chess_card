import { useEffect, useMemo, useState } from 'react';
import type { TrainingPosition } from '@/types/training';
import {
  blackOpeningSuggestions, compatibleOpenings, loadOpeningCatalog, openingMatches, openingPreview, openingSuggestions, recognizedOpening, selectedOpening,
} from '@/utils/openings';
import type { OpeningIndex, OpeningLine } from '@/utils/openings';

export function useOpeningBook(position: TrainingPosition, selectedSquare: string | null, training: boolean) {
  const enabled = position.mode === 'classic';
  const preferBlack = enabled && training && position.fen.split(' ')[1] === 'b';
  const [index, setIndex] = useState<OpeningIndex | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [selection, setSelection] = useState<OpeningLine | null>(null);
  const [previewStep, setPreviewStep] = useState<{ line: OpeningLine; ply: number } | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    loadOpeningCatalog().then(loaded => {
      if (active) setIndex(loaded);
    }).catch(() => {
      if (active) setError(true);
    });
    return () => { active = false; };
  }, [enabled, attempt]);

  const matches = useMemo(() => index ? openingMatches(index, position.fen) : [], [index, position.fen]);
  const compatible = useMemo(() => compatibleOpenings(matches, position.legal_moves, null, preferBlack), [matches, position.legal_moves, preferBlack]);
  const squareMatches = useMemo(() => selectedSquare ? compatibleOpenings(matches, position.legal_moves, selectedSquare, preferBlack) : [], [matches, position.legal_moves, selectedSquare, preferBlack]);
  const current = recognizedOpening(matches);
  const selected = selection ? selectedOpening(selection, matches) : null;
  const nextUci = selected && selected.ply !== null ? selected.line.uci[selected.ply] : undefined;
  const next = nextUci && position.legal_moves.includes(nextUci) && selected && selected.ply !== null
    ? { uci: nextUci, san: selected.line.san[selected.ply] }
    : null;
  const preview = previewStep && index ? openingPreview(index.catalog, previewStep.line, previewStep.ply) : null;

  function previewAt(ply: number) {
    const line = previewStep?.line ?? selected?.line;
    if (line && ply >= 0 && ply <= line.uci.length) setPreviewStep({ line, ply });
  }

  return {
    index, error, current, compatible, squareMatches, selectedSquare, preferBlack,
    suggestions: preferBlack ? blackOpeningSuggestions(compatible) : openingSuggestions(compatible, current), selected, next,
    preview, previewAt, exitPreview: () => setPreviewStep(null),
    select: (line: OpeningLine) => { setSelection(line); setPreviewStep(null); },
    clear: () => { setSelection(null); setPreviewStep(null); },
    retry: () => { setError(false); setAttempt(value => value + 1); },
  };
}

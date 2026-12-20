#!/usr/bin/env python3
"""Generate the browser's opening catalogue from the public-domain Lichess data.

Install chess==1.11.2 before running. The generated JSON is committed so the
application does not need Python, GitHub or the Lichess API at runtime.
"""
import argparse
import csv
import io
import json
from pathlib import Path
from urllib.request import urlopen

import chess.pgn

SOURCE = "https://github.com/lichess-org/chess-openings"
REVISION = "e76b8b4ec5c8aeeba41dac6caf4a60b938f652db"
ROOT = Path(__file__).resolve().parents[1]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source-directory", type=Path, help="Use local a.tsv through e.tsv files")
    args = parser.parse_args()
    positions = []
    position_indices = {}
    openings = []

    def position_index(board):
        key = board.epd(en_passant="legal")
        if key not in position_indices:
            position_indices[key] = len(positions)
            positions.append(key)
        return position_indices[key]

    for volume in "abcde":
        if args.source_directory:
            tsv = (args.source_directory / f"{volume}.tsv").read_text(encoding="utf-8")
        else:
            url = f"https://raw.githubusercontent.com/lichess-org/chess-openings/{REVISION}/{volume}.tsv"
            with urlopen(url, timeout=30) as response:
                tsv = response.read().decode("utf-8")
        for row in csv.DictReader(io.StringIO(tsv), delimiter="\t"):
            game = chess.pgn.read_game(io.StringIO(row["pgn"]))
            if game is None or game.errors:
                raise ValueError(f"Invalid PGN for {row['name']}: {row['pgn']}")
            board = game.board()
            uci = []
            san = []
            line_positions = [position_index(board)]
            for move in game.mainline_moves():
                uci.append(board.uci(move))
                san.append(board.san(move))
                board.push(move)
                line_positions.append(position_index(board))
            if not uci:
                raise ValueError(f"Empty opening: {row['name']}")
            openings.append({"eco": row["eco"], "name": row["name"], "uci": uci, "san": san, "positions": line_positions})

    catalog = {"source": SOURCE, "revision": REVISION, "license": "CC0-1.0", "positions": positions, "openings": openings}
    target = ROOT / "apps/web/public/openings.json"
    target.write_text(json.dumps(catalog, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Generated {len(openings)} opening lines, {len(positions)} positions, {target.stat().st_size:,} bytes")


if __name__ == "__main__":
    main()

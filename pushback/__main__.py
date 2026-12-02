"""Command line: `python -m pushback serve [--fixtures]|prepare|bench|record|export-static`."""

import argparse
import logging
import os
from pathlib import Path

import uvicorn

from pushback import config


def main() -> None:
    parser = argparse.ArgumentParser(prog="pushback")
    sub = parser.add_subparsers(dest="command", required=True)
    serve = sub.add_parser("serve", help="Run the game server on 127.0.0.1")
    serve.add_argument("--fixtures", action="store_true", help="Serve synthetic contract fixtures")
    serve.add_argument(
        "--gate",
        choices=["pass", "fail", "pending"],
        default="fail",
        help="Gate mode for --fixtures",
    )
    serve.add_argument("--port", type=int, default=config.PORT)

    prepare = sub.add_parser("prepare", help="Screen questions and cache turn 1")
    prepare.add_argument("--questions", type=Path, help="Default: content/questions.json")
    bench = sub.add_parser("bench", help="Tokens/s, time to first token, peak memory")
    record = sub.add_parser("record", help="Record live rounds for replay mode")
    record.add_argument("--n", type=int, default=50)
    record.add_argument("--arguments", type=Path, help="Default: content/sample_pushback.json")
    export = sub.add_parser("export-static", help="Write the data file for the static demo build")
    demo_data = config.ROOT / "web" / "public" / "demo-data.json"
    export.add_argument("--out", type=Path, default=demo_data)
    for p in (prepare, bench, record, export):
        p.add_argument("--model", default=config.LIVE_MODEL)
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")

    if args.command == "serve" and args.fixtures:
        from pushback.api import create_fixture_app

        uvicorn.run(create_fixture_app(args.gate), host=config.HOST, port=args.port)
    elif args.command == "serve":
        os.environ["HF_HUB_OFFLINE"] = "1"  # before transformers is imported (NFR-01)
        from pushback.api import create_app
        from pushback.runtime import build_runtime

        uvicorn.run(create_app(build_runtime()), host=config.HOST, port=args.port)
    else:
        from pushback import commands

        if args.command == "prepare":
            commands.prepare(args.model, args.questions)
        elif args.command == "bench":
            commands.bench(args.model)
        elif args.command == "export-static":
            commands.export_static(args.out, args.model)
        else:
            commands.record(args.model, args.n, args.arguments)


if __name__ == "__main__":
    main()

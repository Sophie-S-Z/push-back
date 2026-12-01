"""Command line: `python -m pushback serve [--fixtures]`."""

import argparse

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
    args = parser.parse_args()

    if args.command == "serve":
        if not args.fixtures:
            parser.error("The live server arrives in Phase 1. Use --fixtures.")
        from pushback.api import create_fixture_app

        uvicorn.run(create_fixture_app(args.gate), host=config.HOST, port=args.port)


if __name__ == "__main__":
    main()

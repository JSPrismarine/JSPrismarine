# @jsprismarine/logger

[![Join the Discord Server](https://img.shields.io/discord/704967868885762108?color=%237289DA&label=Discord)](https://discord.gg/kZZCDyCBbW)
[![npm](https://img.shields.io/npm/dt/@jsprismarine/logger)](https://www.npmjs.com/package/@jsprismarine/logger)

Leveled logger with a console transport that buffers boot output until a console attaches, plus a plain-text file transport.

Call `logger.isEnabled(level)` before formatting an expensive message. It reports whether that level will be written, so hot paths can skip both the message and its arguments when the logger would suppress them.

`logger.info(message, component)` still prints `message`. The optional component travels on the log record so the terminal UI can offer the same clicks a Java client would.

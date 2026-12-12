#!/bin/bash
# Stand-in for the `orca` CLI, used only by the tests. Bot names are made up.
case "$1 $2" in
"bot list") echo '{"ok":true,"result":{"bots":[{"id":"id-chief","name":"chief","paused":false},{"id":"id-acme","name":"acme-bot","paused":false},{"id":"id-xyz","name":"xyz-bot","paused":false},{"id":"id-old","name":"legacy-bot","paused":true}],"unreachable":[]}}';;
"bot chats") echo '{"ok":true,"result":{"chats":[{"id":"c1","title":"Rounds","lastSaid":"Build is **green**."}]}}';;
"bot item") echo '{"ok":true,"result":{"items":[]}}';;
"orchestration send")
  if [ -z "$ORCA_TERMINAL_HANDLE" ]; then echo '{"ok":false,"error":{"code":"no_active_sender_terminal","message":"m"}}'; echo "error: no_active_sender_terminal" >&2; exit 1; fi
  printf '%s\n' "$*" >> "$MOCK_DIR/sent.log"; echo '{"ok":true,"result":{"messageId":"m1"}}';;
"orchestration check")
  sleep 0.3
  if [ -f "$MOCK_DIR/sent.log" ] && [ ! -f "$MOCK_DIR/replied" ]; then touch "$MOCK_DIR/replied"; echo '{"ok":true,"result":{"messages":[{"id":"r1","from":"bot:id-acme","body":"done"}]}}'
  else echo '{"ok":false,"error":{"code":"timed_out"}}'; exit 2; fi;;
esac

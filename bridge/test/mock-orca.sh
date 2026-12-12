#!/bin/bash
# Stand-in for the `orca` CLI, used only by the tests. Bot names are made up.
# Output shapes are copied from a real Orca 1.4.302 (see README, "Known gaps").
arg() { local k="$1"; shift; while [ $# -gt 0 ]; do [ "$1" = "$k" ] && { echo "$2"; return; }; shift; done; }
empty='{"ok":true,"result":{"messages":[]}}'
case "$1 $2" in
"bot list") echo '{"id":"r1","ok":true,"result":{"bots":[{"id":"id-chief","name":"chief","agent":"claude","paused":false,"linked":[],"specialty":"s","chats":{"count":1,"home":true}},{"id":"id-acme","name":"acme-bot","agent":"claude","paused":false,"linked":[],"specialty":"s","chats":{"count":2,"home":true}},{"id":"id-xyz","name":"xyz-bot","agent":"claude","paused":false,"linked":[],"specialty":"s","chats":{"count":1,"home":true}},{"id":"id-old","name":"legacy-bot","agent":"claude","paused":true,"linked":[],"specialty":"s","chats":{"count":0,"home":false}}],"unreachable":[]},"_meta":{"runtimeId":"rt"}}';;
"bot chats")
  bot=$(arg --bot "$@")
  echo '{"id":"r2","ok":true,"result":{"bot":"'"$bot"'","chats":[{"id":"c-old","title":"Old","lastActivityAt":100,"lastAsked":"q","lastSaid":"Stale answer.","home":false,"self":false,"closed":false},{"id":"c-home","title":"Home","lastActivityAt":200,"lastAsked":"q","lastSaid":"Build is **green**.","home":true,"homeOf":"owner","self":false,"closed":false}]},"_meta":{"runtimeId":"rt"}}';;
"bot item")
  bot=$(arg --bot "$@")
  if [ "$bot" = "chief" ]; then items='[{"number":1,"title":"Approve the release","status":"needs-you"}]'; else items='[]'; fi
  echo '{"id":"r3","ok":true,"result":{"botId":"id","botName":"'"$bot"'","items":'"$items"',"counts":{}},"_meta":{"runtimeId":"rt"}}';;
"terminal show") echo '{"id":"r7","ok":false,"error":{"code":"terminal_not_found","message":"m"}}'; exit 1;;
"terminal create") echo '{"id":"r8","ok":true,"result":{"terminal":{"processId":1,"handle":"term_mock","tabId":"t","title":"Orca Vision","surface":"visible"}},"_meta":{"runtimeId":"rt"}}';;
"agent read") echo '{"id":"r6","ok":true,"result":{"orcaSessionId":"x","kind":"chat","agent":"claude","source":"chat","entries":[{"kind":"tool","name":"Bash","state":"failed"},{"kind":"message","role":"assistant","text":"Said only in my chat."}],"limited":true,"state":"done"},"_meta":{"runtimeId":"rt"}}';;
"orchestration send")
  if [ -z "$ORCA_TERMINAL_HANDLE" ] && [ -z "$(arg --from "$@")" ]; then echo '{"id":"local","ok":false,"error":{"code":"no_active_sender_terminal","message":"m"}}'; echo "error: no_active_sender_terminal" >&2; exit 1; fi
  printf '%s\n' "$*" >> "$MOCK_DIR/sent.log"
  id="msg_$(wc -l < "$MOCK_DIR/sent.log" | tr -d ' ')"; to=$(arg --to "$@"); chat="orca_session_id:chat-${to#bot:}"
  echo "$id $to $chat" >> "$MOCK_DIR/queue"
  echo '{"id":"r4","ok":true,"result":{"message":{"id":"'"$id"'","run_id":"run_unbound","from_handle":"t1","to_handle":"'"$chat"'","subject":"s","body":"b","type":"question","priority":"normal","thread_id":null,"payload":null,"created_at":"2026-01-01T00:00:00Z","delivered_at":null},"next":"n","mutation":{"requestId":"q","replayed":false}},"_meta":{"runtimeId":"rt"}}';;
"orchestration check")
  sleep 0.3
  if [ ! -s "$MOCK_DIR/queue" ]; then echo "$empty"; exit 0; fi
  read -r id to chat < "$MOCK_DIR/queue"; sed -i.bak 1d "$MOCK_DIR/queue"
  case "$to" in
  bot:id-xyz) body="xyz-bot ended its turn without answering your question, so do it yourself or tell your owner that xyz-bot couldn't take it."; type=status;;
  *) body="done"; type=status;;
  esac
  # One answer to a voice command, and one unrelated piece of mail that must stay silent.
  echo '{"id":"r5","ok":true,"result":{"messages":[{"id":"re_'"$id"'","run_id":"run_unbound","delivery_contract":"current_delivery","from_handle":"'"$chat"'","to_handle":"t1","subject":"Re: s","body":"'"$body"'","type":"'"$type"'","priority":"normal","thread_id":"'"$id"'","payload":null,"created_at":"2026-01-01T00:00:00Z","delivered_at":null},{"id":"other_'"$id"'","from_handle":"term_x","to_handle":"t1","subject":"x","body":"unrelated mail","type":"status","priority":"normal","thread_id":null,"payload":null}],"count":2},"_meta":{"runtimeId":"rt"}}';;
esac

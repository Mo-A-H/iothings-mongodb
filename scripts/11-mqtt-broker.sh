#!/bin/sh
# Report Section 4.11, Snippet 14: install and run the Mosquitto MQTT broker (macOS, Homebrew).
# The broker stays in the foreground, so leave this Terminal tab open ("Broker" tab).
# Mosquitto 2 only accepts connections from this machine unless configured otherwise.
if ! command -v mosquitto >/dev/null 2>&1 && [ ! -x /opt/homebrew/opt/mosquitto/sbin/mosquitto ]; then
  brew install mosquitto
fi
if [ -x /opt/homebrew/opt/mosquitto/sbin/mosquitto ]; then
  /opt/homebrew/opt/mosquitto/sbin/mosquitto -v
else
  mosquitto -v
fi

# To watch every IoThings message, in a second tab:
#   mosquitto_sub -h 127.0.0.1 -t "iothings/#" -v
# To publish one test reading, in a third tab:
#   mosquitto_pub -h 127.0.0.1 -t "iothings/home-001/room-001/dev-001" -m '{"metric":"temperature","value":21.4}'

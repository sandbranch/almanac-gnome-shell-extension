# Almanac - build, install, and try from a checkout.

UUID    := almanac@sandbranch.github.io
SOURCE  := extension
BUILD   := build
BUNDLE  := $(BUILD)/$(UUID).shell-extension.zip
SOURCES := $(shell find $(SOURCE) -type f -not -name '*.compiled')
SCHEMA  := schemas/org.gnome.shell.extensions.almanac.gschema.xml
ICS     := $(BUILD)/test.ics

.PHONY: all pack install uninstall check clean

all: pack

pack: $(BUNDLE)

$(BUNDLE): $(SOURCES)
	mkdir -p $(BUILD)
	find $(SOURCE) -name 'gschemas.compiled' -delete
	gnome-extensions pack $(SOURCE) --schema=$(SCHEMA) --extra-source=calendars.js \
		--extra-source=colors.js --extra-source=days.js --extra-source=marks.js --extra-source=timeline.js --extra-source=strip.js \
		--out-dir=$(BUILD) --force

install: pack
	gnome-extensions install $(BUNDLE) --force
	@echo 'On Wayland, log out and back in: the shell caches extension modules.'

uninstall:
	gnome-extensions uninstall $(UUID) || true

# Runs in a headless nested shell with a made-up calendar, made fresh around
# the current time; screenshots go to OUT (default /tmp).
check:
	mkdir -p $(BUILD)
	glib-compile-schemas $(SOURCE)/schemas
	tools/make-test-calendar $(ICS)
	ALMANAC_ICS=$(ICS) OUT=$${OUT:-/tmp} tools/try-shell tools/checks/day.sh
	ALMANAC_ICS=$(ICS) OUT=$${OUT:-/tmp} tools/try-shell tools/checks/days.sh
	ALMANAC_ICS=$(ICS) ALMANAC_STUB_CALENDAR=1 tools/try-shell tools/checks/click.sh
	ALMANAC_ICS=$(ICS) ALMANAC_STUB_CALENDAR=1 tools/try-shell tools/checks/toggles.sh

clean:
	rm -rf $(BUILD)

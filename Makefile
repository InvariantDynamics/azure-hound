SHELL := /bin/bash
NPM ?= npm

.PHONY: install stack-up stack-down migrate dev serve-local workers scheduler build test typecheck audit remediation-export tofu-export inventory

install:
	$(NPM) install

stack-up:
	$(NPM) run stack:up

stack-down:
	$(NPM) run stack:down

migrate:
	$(NPM) run migrate

dev:
	$(NPM) run dev

serve-local:
	$(NPM) run serve:local

workers:
	$(NPM) run dev:workers

scheduler:
	$(NPM) run dev:scheduler

build:
	$(NPM) run build

test:
	$(NPM) run test

typecheck:
	$(NPM) run typecheck

audit:
	$(NPM) run audit:local

remediation-export:
	$(NPM) run remediation:export

tofu-export:
	$(NPM) run tofu:export

inventory: stack-up audit remediation-export

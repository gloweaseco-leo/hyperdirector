#!/usr/bin/env node
'use strict';
// Environment detection is deliberately separate from provisioning.
try {
  require('./run-hyperframes.js').main(['doctor']);
} catch (error) {
  console.error('BLOCKED: ' + error.message);
  process.exitCode = 1;
}

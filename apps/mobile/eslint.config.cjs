const expo = require('eslint-config-expo/flat');

module.exports = [
  ...expo,
  { rules: { 'no-console': 'error' } },
];

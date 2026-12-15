const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// The reader's page scripts (bridge, Mermaid) ship as assets, not as app code.
config.resolver.assetExts.push('webjs');

module.exports = config;

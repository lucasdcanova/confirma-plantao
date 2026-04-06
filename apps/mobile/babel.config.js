try {
  const { loadRootEnv } = require('../../scripts/load-root-env.cjs')
  loadRootEnv(__dirname)
} catch {
  // Ignore on EAS Build where root scripts may not be resolvable
}

module.exports = function (api) {
  api.cache(true)
  return {
    presets: ['babel-preset-expo'],
    plugins: [
      [
        'module-resolver',
        {
          root: ['./'],
          alias: {
            '@': './',
            '@components': './components',
            '@hooks': './hooks',
            '@lib': './lib',
            '@store': './store',
          },
        },
      ],
      'react-native-reanimated/plugin',
    ],
  }
}

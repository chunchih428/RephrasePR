const {isAbsolute} = require('node:path')
const {globSync: findDirectories} = require('tinyglobby')

// Deliberately implements only the API used by the pinned Next 16.5 lint plugin.
// tinyglobby defaults differ: a literal directory must not expand into descendants,
// and absolute input must remain absolute. Never advertise general fast-glob parity.
exports.globSync = function globSync(pattern, options = {}) {
  if (typeof pattern !== 'string' || options.onlyDirectories !== true) {
    throw new TypeError('Unsupported Next lint directory glob operation.')
  }
  return findDirectories(pattern, {
    ...options,
    expandDirectories: false,
    absolute: isAbsolute(pattern) || options.absolute === true,
  }).map((directory) => directory === '/' || /^[A-Za-z]:\/$/.test(directory)
    ? directory : directory.replace(/\/$/, ''))
}

import processCaller from './process';
import scopeGroupTypeDefaults from './scopeGroupTypes.json';

test('Should return basic dev caller parts', () => {
  const {
    name,
    canonicalName,
    identifier,
    canonicalIdentifier,
    scopes,
    canonicalScopes,
    canonicalScopesByKey
  } = processCaller('dev', scopeGroupTypeDefaults);

  const { env: envScope, site: siteScope, target: targetScope } = canonicalScopesByKey;

  expect(name).toBe('dev');
  expect(canonicalName).toBe('dev.primary.concrete');
  expect(identifier).toBe('dev');
  expect(canonicalIdentifier).toBe('dev.primary');
  expect(canonicalScopes).toEqual(['dev', 'primary', 'concrete']);
  expect(scopes).toEqual(['dev']);
  expect(envScope).toBe('dev');
  expect(siteScope).toBe('primary');
  expect(targetScope).toBe('concrete');
});

test('Should compute with different delimiters', () => {
  const { name, canonicalName, canonicalIdentifier } = processCaller(
    'dev.pseudo',
    scopeGroupTypeDefaults,
    { scopeOutputDelimiter: '-' }
  );

  expect(name).toBe('dev-pseudo');
  expect(canonicalName).toBe('dev-primary-pseudo');
  expect(canonicalIdentifier).toBe('dev-primary');
});

test('Should return dev.pseudo caller parts', () => {
  const processed = processCaller('dev-pseudo', scopeGroupTypeDefaults, {
    scopeInputDelimiter: '-'
  });

  const {
    name,
    canonicalName,
    identifier,
    canonicalIdentifier,
    scopes,
    canonicalScopes,
    canonicalScopesByKey
  } = processed;

  const { env: envScope, site: siteScope, target: targetScope } = canonicalScopesByKey;

  expect(name).toBe('dev.pseudo');
  expect(canonicalName).toBe('dev.primary.pseudo');
  expect(identifier).toBe('dev');
  expect(canonicalIdentifier).toBe('dev.primary');
  expect(scopes).toEqual(['dev', 'pseudo']);
  expect(canonicalScopes).toEqual(['dev', 'primary', 'pseudo']);
  expect(envScope).toBe('dev');
  expect(siteScope).toBe('primary');
  expect(targetScope).toBe('pseudo');
});

test('Should return caller parts from different scope group types', () => {
  const scopeGroupTypes = {
    location: {
      default: 'primary',
      scopes: ['primary', 'secondary']
    },
    target: {
      default: 'concrete',
      scopes: ['concrete', 'test-1']
    },
    another: {
      default: 'test2',
      scopes: ['test2', 'test3']
    }
  };

  const processed = processCaller('demo.secondary.test-1', scopeGroupTypes);

  const {
    name,
    canonicalName,
    identifier,
    canonicalIdentifier,
    scopes,
    canonicalScopes,
    canonicalScopesByKey
  } = processed;

  const {
    env: envScope,
    location: locationScope,
    target: targetScope,
    another: anotherScope
  } = canonicalScopesByKey;

  expect(name).toBe('demo.secondary.test-1');
  expect(canonicalName).toBe('demo.secondary.test-1.test2');
  expect(identifier).toBe('demo.secondary');
  expect(canonicalIdentifier).toBe('demo.secondary');
  expect(scopes).toEqual(['demo', 'secondary', 'test-1']);
  expect(canonicalScopes).toEqual(['demo', 'secondary', 'test-1', 'test2']);
  expect(envScope).toBe('demo');
  expect(locationScope).toBe('secondary');
  expect(targetScope).toBe('test-1');
  expect(anotherScope).toBe('test2');
});

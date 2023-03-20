import identifyWorkItemsInAllContexts from '../identify';

const pattern = String.raw`\b[a-zA-Z]+-\d+\b`;

test('Should find work item in context provided without resolver', () => {
  const context =
    'This is a test with ENIFP-1234, to see if it finds the work item and removes its duplicates ENIFP-1234.';
  const workItems = identifyWorkItemsInAllContexts([context], [pattern]);

  expect(workItems).toEqual(['ENIFP-1234']);
});

test('Should find work item in context provided with resolver', () => {
  const context = 'This is a test with resolve -> ENIFP-1234. But does not ENIFP-2222';
  const workItems = identifyWorkItemsInAllContexts([context], [pattern], ['resolve']);

  expect(workItems).toEqual(['ENIFP-1234']);
});

test('Should find work item in context provided with resolver - variant 2', () => {
  const context = 'This is a test with resolve=ENIFP-1234. But does not ENIFP-2222';
  const workItems = identifyWorkItemsInAllContexts([context], [pattern], ['resolve']);

  expect(workItems).toEqual(['ENIFP-1234']);
});

test('Should find work item in context provided with resolver - variant 3', () => {
  const context = 'This is a test with resolve ENIFP-1234. But does not ENIFP-2222';
  const workItems = identifyWorkItemsInAllContexts([context], [pattern], ['resolve']);

  expect(workItems).toEqual(['ENIFP-1234']);
});

test('Should find work item in context provided with resolver - variant 4', () => {
  const context = 'This is a test with resolve: ENIFP-1234. But does not ENIFP-2222';
  const workItems = identifyWorkItemsInAllContexts([context], [pattern], ['resolve']);

  expect(workItems).toEqual(['ENIFP-1234']);
});

test('Should find multiple work items in context provided', () => {
  const context =
    'This is a test with closes ENIFP-1234, to see if it finds the work item and removes its duplicates ENIFP-1234. This one too updates WE-11111, but not WE-132abc';
  const workItems = identifyWorkItemsInAllContexts([context], [pattern], ['closes', 'updates']);

  expect(workItems).toEqual(['ENIFP-1234', 'WE-11111']);
});

test('Should find multiple work items in multiple contexts removing duplicates keeping sort priority', () => {
  const contexts = [
    'This is a test with ENIFP-1234',
    'This one too WE-11111',
    'but not WE-132abc',
    'And another WE-22222, but not duplicate WE-11111',
    'Yet another but duplicates ENIFP-1234'
  ];
  const workItems = identifyWorkItemsInAllContexts(contexts, [pattern]);

  expect(workItems).toEqual(['ENIFP-1234', 'WE-11111', 'WE-22222']);
});

test('Should produce empty list when no work items found', () => {
  const context = 'This is a test with incorrect work item ENIFP-12abc34';
  const workItems = identifyWorkItemsInAllContexts([context], [pattern]);

  expect(workItems).toHaveLength(0);
});

test('Should find multiple work items in multiple contexts using multiple patterns removing duplicates', () => {
  const contexts = [
    'This is a test with ENIFP-1234',
    'This one too WE-11111',
    'but not WE-132abc',
    'And another WE-22222, but not duplicate WE-11111',
    'Yet another but duplicates ENIFP-1234'
  ];
  const workItems = identifyWorkItemsInAllContexts(contexts, [pattern, pattern]);

  expect(workItems).toEqual(['ENIFP-1234', 'WE-11111', 'WE-22222']);
});

test('Should find multiple work items in multiple contexts using multiple patterns', () => {
  const contexts = [
    'This is a test with ENIFP-1234',
    'This one too WE-11111',
    'but not WE-132abc',
    'And another WE-22222, but not duplicate WE-11111',
    'Yet another but duplicates ENIFP-1234'
  ];
  const workItems = identifyWorkItemsInAllContexts(contexts, [
    String.raw`\bENIFP-\d+\b`,
    String.raw`\bWE-\d+\b`
  ]);

  expect(workItems).toEqual(['ENIFP-1234', 'WE-11111', 'WE-22222']);
});

test('Should find multiple work items in multiple contexts using multiple patterns with resolver', () => {
  const contexts = [
    'This is a test with resolve ENIFP-1234',
    'This one too update WE-11112',
    'but not WE-132abc',
    'And another WE-22222, but not duplicate close -> WE-11111',
    'Yet another but duplicates ENIFP-222222'
  ];
  const workItems = identifyWorkItemsInAllContexts(
    contexts,
    [String.raw`\bENIFP-\d+\b`, String.raw`\bWE-\d+\b`],
    ['resolve', 'update', 'close']
  );

  expect(workItems).toEqual(['ENIFP-1234', 'WE-11112', 'WE-11111']);
});

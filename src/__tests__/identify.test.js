import identifyWorkItemsInAllContexts from '../identify';

const pattern = String.raw`\b[a-zA-Z]+-\d+\b`;

test('Should find work item in context provided without resolver', () => {
  const context =
    'This is a test with XYZ-1234, to see if it finds the work item and removes its duplicates XYZ-1234.';
  const workItems = identifyWorkItemsInAllContexts([context], [pattern]);

  expect(workItems).toEqual(['XYZ-1234']);
});

test('Should find work item in context provided with resolver', () => {
  const context = 'This is a test with resolve -> XYZ-1234. But does not XYZ-2222';
  const workItems = identifyWorkItemsInAllContexts([context], [pattern], ['resolve']);

  expect(workItems).toEqual(['XYZ-1234']);
});

test('Should find work item in context provided with resolver - variant 2', () => {
  const context = 'This is a test with resolve=XYZ-1234. But does not XYZ-2222';
  const workItems = identifyWorkItemsInAllContexts([context], [pattern], ['resolve']);

  expect(workItems).toEqual(['XYZ-1234']);
});

test('Should find work item in context provided with resolver - variant 3', () => {
  const context = 'This is a test with resolve XYZ-1234. But does not XYZ-2222';
  const workItems = identifyWorkItemsInAllContexts([context], [pattern], ['resolve']);

  expect(workItems).toEqual(['XYZ-1234']);
});

test('Should find work item in context provided with resolver - variant 4', () => {
  const context = 'This is a test with resolve: XYZ-1234. But does not XYZ-2222';
  const workItems = identifyWorkItemsInAllContexts([context], [pattern], ['resolve']);

  expect(workItems).toEqual(['XYZ-1234']);
});

test('Should find multiple work items in context provided', () => {
  const context =
    'This is a test with closes XYZ-1234, to see if it finds the work item and removes its duplicates XYZ-1234. This one too updates ABC-11111, but not ABC-132abc';
  const workItems = identifyWorkItemsInAllContexts([context], [pattern], ['closes', 'updates']);

  expect(workItems).toEqual(['XYZ-1234', 'ABC-11111']);
});

test('Should find multiple work items in multiple contexts removing duplicates keeping sort priority', () => {
  const contexts = [
    'This is a test with XYZ-1234',
    'This one too ABC-11111',
    'but not ABC-132abc',
    'And another ABC-22222, but not duplicate ABC-11111',
    'Yet another but duplicates XYZ-1234'
  ];
  const workItems = identifyWorkItemsInAllContexts(contexts, [pattern]);

  expect(workItems).toEqual(['XYZ-1234', 'ABC-11111', 'ABC-22222']);
});

test('Should produce empty list when no work items found', () => {
  const context = 'This is a test with incorrect work item XYZ-12abc34';
  const workItems = identifyWorkItemsInAllContexts([context], [pattern]);

  expect(workItems).toHaveLength(0);
});

test('Should find multiple work items in multiple contexts using multiple patterns removing duplicates', () => {
  const contexts = [
    'This is a test with XYZ-1234',
    'This one too ABC-11111',
    'but not ABC-132abc',
    'And another ABC-22222, but not duplicate ABC-11111',
    'Yet another but duplicates XYZ-1234'
  ];
  const workItems = identifyWorkItemsInAllContexts(contexts, [pattern, pattern]);

  expect(workItems).toEqual(['XYZ-1234', 'ABC-11111', 'ABC-22222']);
});

test('Should find multiple work items in multiple contexts using multiple patterns', () => {
  const contexts = [
    'This is a test with XYZ-1234',
    'This one too ABC-11111',
    'but not ABC-132abc',
    'And another ABC-22222, but not duplicate ABC-11111',
    'Yet another but duplicates XYZ-1234'
  ];
  const workItems = identifyWorkItemsInAllContexts(contexts, [
    String.raw`\bXYZ-\d+\b`,
    String.raw`\bABC-\d+\b`
  ]);

  expect(workItems).toEqual(['XYZ-1234', 'ABC-11111', 'ABC-22222']);
});

test('Should find multiple work items in multiple contexts using multiple patterns with resolver', () => {
  const contexts = [
    'This is a test with resolve XYZ-1234',
    'This one too update ABC-11112',
    'but not ABC-132abc',
    'And another ABC-22222, but not duplicate close -> ABC-11111',
    'Yet another but duplicates XYZ-222222'
  ];
  const workItems = identifyWorkItemsInAllContexts(
    contexts,
    [String.raw`\bXYZ-\d+\b`, String.raw`\bABC-\d+\b`],
    ['resolve', 'update', 'close']
  );

  expect(workItems).toEqual(['XYZ-1234', 'ABC-11112', 'ABC-11111']);
});

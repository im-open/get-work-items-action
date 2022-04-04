import processWorkItems, { WORK_ITEM_PATTERN } from './process';

const pattern = new RegExp(WORK_ITEM_PATTERN, 'g');

test('Should find work item in context provided', () => {
  const context =
    'This is a test with ENIFP-1234, to see if it finds the work item and removes its duplicates ENIFP-1234.';
  const workItems = processWorkItems([context], pattern);

  expect(workItems).toEqual(['ENIFP-1234']);
});

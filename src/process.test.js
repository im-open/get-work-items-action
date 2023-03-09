import { DEFAULT_WORK_ITEM_PATTERN } from './globals';
import processWorkItems from './process';

const pattern = DEFAULT_WORK_ITEM_PATTERN;

test('Should find work item in context provided', () => {
  const context =
    'This is a test with ENIFP-1234, to see if it finds the work item and removes its duplicates ENIFP-1234.';
  const workItems = processWorkItems([context], [pattern]);

  expect(workItems).toEqual(['ENIFP-1234']);
});

test('Should find multiple work items in context provided', () => {
  const context =
    'This is a test with ENIFP-1234, to see if it finds the work item and removes its duplicates ENIFP-1234. This one too WE-11111, but not WE-132abc';
  const workItems = processWorkItems([context], [pattern]);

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
  const workItems = processWorkItems(contexts, [pattern]);

  expect(workItems).toEqual(['ENIFP-1234', 'WE-11111', 'WE-22222']);
});

test('Should produce empty list when no work items found', () => {
  const context = 'This is a test with incorrect work item ENIFP-12abc34';
  const workItems = processWorkItems([context], [pattern]);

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
  const workItems = processWorkItems(contexts, [pattern, pattern]);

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
  const workItems = processWorkItems(contexts, [/\bENIFP-\d+\b/gi, /\bWE-\d+\b/gi]);

  expect(workItems).toEqual(['ENIFP-1234', 'WE-11111', 'WE-22222']);
});

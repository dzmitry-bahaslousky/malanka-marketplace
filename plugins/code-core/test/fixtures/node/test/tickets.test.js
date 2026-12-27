'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { findByStatus } = require('../tickets');

test('finds tickets with the given status', () => {
  const tickets = [{ id: 1, status: 'open' }, { id: 2, status: 'closed' }];
  assert.deepStrictEqual(findByStatus(tickets, 'open').map((ticket) => ticket.id), [1]);
});

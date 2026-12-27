'use strict';

const STATUSES = ['open', 'closed'];

function findByStatus(tickets, status) {
  if (!STATUSES.includes(status)) throw new RangeError(`Unknown ticket status "${status}"`);
  return tickets.filter((ticket) => ticket.status === status);
}

function findByAssignee(tickets, assignee) {
  return tickets.filter((ticket) => ticket.assignee === assignee);
}

module.exports = { findByStatus, findByAssignee };

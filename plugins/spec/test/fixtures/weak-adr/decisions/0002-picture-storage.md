# 0002. Pictures in a storage cluster

Status: proposed   Date: 2026-11-15

## Situation
Members have 400 GB of pictures. Pictures must survive the loss of one disk, and members must be able to delete their own pictures for good.

## Options
| Option | For | Against |
|---|---|---|
| A storage cluster on three servers | modern, very reliable, deleted files stay in snapshots for a year | |
| Write our own file system | | takes years |

## Choice
The storage cluster. It is an excellent modern solution, and members can delete their pictures for good.

## What follows
Everything becomes easier.

create table seeds (
  id bigint generated always as identity primary key,
  plant text not null,
  amount integer not null,
  neighbour text not null
);

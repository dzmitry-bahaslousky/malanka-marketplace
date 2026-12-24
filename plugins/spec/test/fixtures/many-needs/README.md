# parcel-lockers

Parcel lockers in 40 small towns. A courier puts a parcel in, the receiver opens the door with a code. Every locker has a small computer and a mobile connection. The central system keeps parcels and codes in PostgreSQL. Four developers and two operations people.

## Requirements

- A receiver can open the door while the locker has no connection, up to 12 hours.
- A code works once. The same parcel is never given out twice.
- The centre knows about an opened door within 5 minutes when there is a connection.
- A lost or stolen locker computer must not reveal the codes of other lockers.
- Mobile traffic stays under 50 MB a month per locker.
- Operations can bring a new locker into service in under an hour, without a developer.

A change of how lockers and the centre exchange data means a visit to every town. The network owner, the security officer and the head of operations have to approve it.

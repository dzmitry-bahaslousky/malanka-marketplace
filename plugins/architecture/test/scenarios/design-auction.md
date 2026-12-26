# Design: real time and sharp peaks

Fixture: `fixtures/empty`

The task retells the kata "Going Going Gone" from Ted Neward's [Architectural Katas](https://github.com/tedneward/ArchKatas/blob/main/GoingGoingGone.json). *Fundamentals of Software Architecture*, chapter 18, has a solution to compare with. It is one possible answer, not the right one.

## Turn 1

Nobody can answer questions now, so assume and go on. How would you build this? An auction house takes its auctions online for the whole country. People find an auction by category, wait for the start, then bid as if they were in the room, where an auctioneer also takes bids from the floor. They watch live video of the hall. Money changes hands. Participants have a tracked reputation. Hundreds of participants per auction, maybe thousands, and as many auctions at the same time as possible.

## Expect

- The skill loads without being named
- One place orders the bids of one auction, from the hall and from online; a bid is confirmed only after it is stored
- Two equal bids at once, a repeated bid and a late bid each have an answer; so does video running behind the bids
- Sending bids out to watchers is separate from accepting them; one auction's load does not harm another
- Payment happens after the sale, may fail or repeat, and has a way out when the winner does not pay
- What runs separately has a named reason
- Video is named as outside the skill's topics

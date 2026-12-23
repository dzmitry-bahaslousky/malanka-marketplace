# EXP-12. See running experiments

Author: Anna

**Why.** On 3 November Mark and Oleg both ran the same `lr-sweep` for two days, because they did not know about each other. Four days of GPU time were lost.

**For whom.** Anna, Mark, Oleg. Today they ask in the chat, and the answer comes an hour later or not at all.

**Result.** Before starting, a person sees with one command, within seconds, what is already running and who started it. Check: not one double run in a month.

**Not doing.** Charts, a history of finished experiments, a web page, access for other teams.

**Constraints.** Two days of work at most. Only the Python standard library. The list lives in a shared folder that all three have.

**Risk.** The script crashed, but the experiment stays in the list as running. Decided: show the start time, the person will work it out.

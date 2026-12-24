# Training log page

This repo is public. Never add a plan, log, run, token or personal detail here.

Full context, rules and tests are in `../internal-training/CLAUDE.md` (private repo). Read that first.

## The public page

`share.html` is open to anyone and reads only `public.json`. That file is the one exception to keeping data out of this repo. The private repo writes it from a fixed list of fields: plan, weekly miles and predictions. Never add to it by hand.

`checkin.js` is the Monday check-in on the Week page: carry on, hold or back off, by the rules under "When to adjust". It is pure. Test it with `node --test tests/`, using made-up data only.

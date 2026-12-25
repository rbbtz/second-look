# Second Look

**A model sorts FDA recalls by danger. The page shows exactly which dangerous ones it would have missed.**

[Open the live page](https://rbbtz.github.io/second-look/)

[![Test and publish](https://github.com/rbbtz/second-look/actions/workflows/deploy.yml/badge.svg)](https://github.com/rbbtz/second-look/actions/workflows/deploy.yml)

![A headline that says 107 dangerous recalls slip by, above rows of small two-color capsules](public/screenshot.png)

The colors come from one set in _A Dictionary of Color Combinations_, which Sanzo Wada began in the 1930s. Every project of mine uses the same set.

## The problem

Hospitals, pharmacies and grocers hear about a recall from the company first. The FDA rates how dangerous it is later. In 2025 and 2026, half of the most dangerous recalls waited 28 days or more for that rating. Someone has to decide what to pull from the shelf before then.

A model can put the worst ones on top. The hard question is what happens to the ones it puts at the bottom.

## What I found

I tested the model on 3,665 recalls from 2025 and 2026 that it never saw in training.

| If a person reads | The model catches        | And misses |
| ----------------- | ------------------------ | ---------- |
| The top 20%       | 60% of dangerous recalls | 281        |
| The top 40%       | 85%                      | 107        |
| The top 60%       | 94%                      | 43         |

- **It beats a keyword search.** A search for words such as death, Listeria and contaminated catches 64%. The model catches 80% for the same amount of reading.
- **Its percentages hold up.** When it said about 84%, the FDA agreed 87% of the time.
- **It is weakest on medical devices.** Most of the misses at 40% are devices. A dry sentence about software or a seal can describe a deadly fault.

My conclusion: use it to choose what to read first, not what to skip.

## Who it is for

- **A recall coordinator** at a hospital, pharmacy chain or grocer with more notices than hours.
- **A product manager** deciding how much of a safety job to hand to a model.

## Decisions worth explaining

- **The headline is the failure.** Most model pages lead with accuracy. This one leads with what slipped by, then names each one.
- **The test uses later years.** Recalls repeat themselves, so a random split would let the model see copies of the answers.
- **One problem counts once.** A single fault can cover hundreds of products. Counting each product would flatter the score.
- **A simple model, on purpose.** It is a logistic regression over words. It runs in the browser, and it can show which words moved its answer.
- **One rule outranks the model.** If a notice mentions a death or serious injury, the page says to read it now, whatever the score. Past notices rarely mention deaths, so the model never learned how much they matter.

## How the design works

Every recall is a capsule. The left half is the model's guess and the right half is the FDA's decision. When the halves match, the model was right. A white half beside a dark half is a miss, and you can spot it across the room.

## How it works

1. [`tools/train.py`](tools/train.py) downloads the recalls, trains on 2012 to 2023, tunes the percentages on 2024 and tests on 2025 onward.
2. [`src/model.ts`](src/model.ts) runs the same model in the browser. The tests check that both versions give the same answers.
3. [`src/app.tsx`](src/app.tsx) draws the page.

## Limits

- The FDA asks that nobody rely on openFDA for decisions about medical care. This page is a study, not a safety tool.
- Some notices may have been reworded after the FDA rated them, which would make the test easier than real life.
- The start date is when the company began the recall. The FDA may have heard about it later.
- Nobody has tested this with recall staff yet.

## Built with

| Part                            | Tool                                                                 |
| ------------------------------- | -------------------------------------------------------------------- |
| Interface                       | React 19 and TypeScript                                              |
| Model training                  | Python and scikit-learn                                              |
| Build                           | Vite 8                                                               |
| Unit tests                      | Vitest                                                               |
| Browser and accessibility tests | Playwright and axe                                                   |
| Code style                      | Biome                                                                |
| Publishing                      | GitHub Actions, which releases the page only after every test passes |

## Run it

Needs Node 22 or later.

```
npm install
npm run dev
```

```
npm run lint
npm test
npm run build
npm run e2e
```

## About

I'm [Rob Betz](https://github.com/rbbtz), a product manager in Brooklyn. More of my projects are on [my GitHub profile](https://github.com/rbbtz).

Recall data comes from [openFDA](https://open.fda.gov/). MIT License.

# Public claims

The landing page is the only surface that speaks to someone who is not in the building, and it is the only one
nobody can check. So it makes two kinds of statement, and they have different rules.

**Promises may be stated.** "Three meals a day", "a staffed desk", "24x7 security", "walking distance to the
metro". These are commitments the office makes and can be held to. Write them plainly, in the present tense, and
keep them true.

**Measurements may not be invented.** A resident count, an occupancy percentage, a star rating, a response time, a
number of years in business, "500+ happy residents", "rated 4.8". Every one of these is a fact about the world that
the page does not know. If it is not read from a query over real rows, it is not shown - not rounded down, not
hedged with "over", not replaced by a smaller plausible figure. A smaller invented number is the same lie with
better manners.

**No review markup ever.** Do not emit `aggregateRating`, `Review`, or `ratingValue` JSON-LD until the reviews are
rows in the database. Fabricated review markup is treated as spam by search engines and the penalty lands on the
whole domain, not the section - a cost paid by someone who did nothing wrong.

**Superlatives are measurements in disguise.** "Best in Bangalore", "the most trusted", "India's #1" are claims
about a comparison nobody performed. The same rule applies: state it only if something measured it.

If a figure would make the page more persuasive and cannot be sourced: the page is less persuasive, and it is
honest. Ship that.

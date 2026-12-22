# Pointer-answer cards

Cards whose `short_answer_md` or `answer_md` is under 20 words and matches a pointer
pattern ("See §…", "see above", anchor link). These are detected at render time in
`app/(tabs)/review.tsx` and shown with an "Open section" button instead of a plain answer.

**To fix:** edit the source note to replace the pointer with the actual answer text.

## How to generate this list

Connect the POCO F7 and run a query against the app's database:

```sql
SELECT id, path, start_line, short_answer_md, answer_md
FROM cards
WHERE active = 1
  AND (
    lower(coalesce(short_answer_md, answer_md)) LIKE '%see §%'
    OR lower(coalesce(short_answer_md, answer_md)) LIKE '%see above%'
    OR lower(coalesce(short_answer_md, answer_md)) LIKE '%see section%'
    OR (
      length(replace(trim(coalesce(short_answer_md, answer_md)), ' ', '')) < 100
      AND coalesce(short_answer_md, answer_md) LIKE '[%](#%)'
    )
  );
```

Run with the Node SQLite dev shell or add a query to `app/dev/eval.native.tsx`.

## Known pointer cards (from code review)

The pattern `See §22 verbatim — that's this exact question.` was observed in the
screen recording (B20). The card originates from one of the interview prep notes.
Identified visually at recording second 347; exact card ID not available without
the live database.

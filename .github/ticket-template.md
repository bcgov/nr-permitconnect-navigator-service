# Jira ticket template

When asked for a Jira ticket, start with a suggested ticket name (the summary line), then write the body in the
template below. The headings use Jira wiki markup (`*bold*`).

The lines under each heading are instructions for what to write there. Replace them with content; don't copy them
into the ticket. "For tech debt" and "If tech debt" lines apply only to tech-debt tickets.

Under Developer Priority Assessment, give the single chosen number with its label and a short reason (e.g.
`3 = Medium - ...`), instead of the full 1–5 scale. Follow it with the high-level solution overview.

```text
*Description:*

A clear and concise description of what the task is
For tech debt, how was it incurred?

*Purpose:*

The reason(s) why this task is needed and/or what value it adds
For tech debt, clearly articulate the impact of not addressing it

*Developer Priority Assessment:*

For technical task tickets, assign a developer assessment of priority number:

1 = Idle - Nice to have but low impact
2 = Low - Do if there are extra cycles
3 = Medium - Standard/average task weighting/criticality
4 = High - Tasks that may have adverse impact if not done within quarter
5 = Critical - Tasks that will have adverse impact if not done within sprint

Offer a high-level overview of the proposed solution or steps needed

*Acceptance Criteria:*

If tech debt, highlight the benefits of resolving it.
Clearly specify what done looks like. If tech debt, will this mean it is "paid off"?
Add any other context about the task here

*Errata:*

Include any optional notes, references and supplementary information here
```

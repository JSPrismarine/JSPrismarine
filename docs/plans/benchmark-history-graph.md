# Benchmark history graph redesign

Status: Variant C is implemented in the same pull request, after review feedback chose it over
the first implementation. Variants A and B remain here as mockups. The charts under the rows
keep Variant A's fixes: lines without per-run marks, latest values in legends, weekly dates,
and labels at the brand label size.

Mockups are drawn from the generated world history in `benchmarks.json` to 2026-12-23.

![Variant A mockup](benchmark-history-graph/mockups/variant-a-line-first.png)

![Variant B mockup](benchmark-history-graph/mockups/variant-b-panels-per-server.png)

![Variant C mockup](benchmark-history-graph/mockups/variant-c-latest-first.png)

The HTML files sit beside the PNGs in `docs/plans/benchmark-history-graph/mockups/` in the
repository, at
[variant-a-line-first.html](https://github.com/JSPrismarine/JSPrismarine/blob/master/docs/plans/benchmark-history-graph/mockups/variant-a-line-first.html),
[variant-b-panels-per-server.html](https://github.com/JSPrismarine/JSPrismarine/blob/master/docs/plans/benchmark-history-graph/mockups/variant-b-panels-per-server.html)
and
[variant-c-latest-first.html](https://github.com/JSPrismarine/JSPrismarine/blob/master/docs/plans/benchmark-history-graph/mockups/variant-c-latest-first.html).

## What was wrong

- Every run drew a visible mark. With 39 to 69 points per series, the marks overlapped into
  bands and the lines underneath stopped reading as trends.
- Axis labels, rule labels, date labels and tooltips were set at 11px or 12px. The brand guide
  sets 13px as the smallest label size, so every chart label was under the floor.
- The date row showed only the first and last day. A month of history had no dates in between.
- On CPU ratio panels, the yellow rule labels overlapped into a stripe where runner CPUs
  changed daily, and the weekly dates overlapped as well.
- The latest value of each series needed a hover to find. Touch screens cannot hover, and the
  marks are not focusable.
- The plot corner radius was 4px, which matches no brand radius.
- The card header's figure select has a minimum content width from its longest option,
  "Chunks per CPU second while playing". At phone width that pushed the whole history card
  past the screen edge. This predates the redesign and is fixed with it.

## Variant A: line first (superseded by Variant C)

Lines stand alone. One mark per series sits at its latest run, and the legend entry carries
that latest value in mono. Dates run weekly under the plot and thin to the ends on narrow
panels. Yellow CPU rules keep their lines and tooltips but drop their text, since the section
introduction already says what a yellow rule means. Axis, rule, date and tooltip text all sit
at the 13px label size, grid lines strengthened, plot corners at the control radius, and the
JSPrismarine line carries the extra stroke weight.

Trade-offs. The latest value lives in the legend rather than at the line's end, so nothing
collides where lines converge. Runs behind the latest point are hover-only, as before.

## Variant B: one panel per server

Small multiples on a shared scale. Each server gets its own panel, headed by its latest value
and the change since its first point. Flat series and moving series stop competing in one
plot, and the change chip answers "did it get better or worse" without reading a line.

Trade-offs. Three panels take the height of about two chart cards, and the ratio figures
would need the same treatment per pinned server. The shared scale makes the smallest server
sit along the bottom, which is honest but quiet.

## Variant C: latest first, chart second (implemented here)

Rows carry the answer first: latest value, change since the first point, a sparkline for
shape. The full chart follows underneath. For ratio figures the rows are JSPrismarine over
each pinned server, with log sparklines on each series' own range. Counted sparklines share
one scale across the figure. This suits a reader who wants the current standing in one glance
and the history only on request.

Trade-offs. The chart becomes secondary, so a break in a line or a CPU change is harder to
spot. Sparklines at row height hide the very volatility the full chart exists to show.

## Recommendation

Variant C, as now implemented. The rows answer the two questions readers actually ask of a
history, namely where each server stands now and whether it improved, without a hover. The
charts below keep Variant A's fixes for readers who want every run. Variant A's legend values
stay, so the latest figure appears twice by design: once as the row's headline and once at the
line it describes.

## Open questions for iteration

- Should clustered CPU rules collapse into one band where CPUs changed daily? They are thin
  now, but the left edge of a CPU panel is still a barcode when history is dense.
- Should the marks stay hover-only, or should the latest point also be keyboard focusable
  with the same tooltip? The section summary already gives every series a text form.
- Should ratio panels share one y-axis? Each panel scales to its own series today, so the
  Pumpkin and BDS panels are not directly comparable by eye.
- Should the rows' change always measure from the series' first point, or from a fixed recent
  point such as the run before last? First-point change grows stale as history lengthens.
- Should Variant B's per-server panels replace the counted chart below the rows, now that the
  rows carry each server's headline figure? The two figure kinds already draw differently.

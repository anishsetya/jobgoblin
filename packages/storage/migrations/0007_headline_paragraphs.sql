-- A summary paragraph saved as the headline becomes the summary it is. Before 0006 there was no 'summary' kind, so
-- setup squeezed the paragraph under the name into the headline, and it printed as a block of text between the name
-- and the contact line. 0006 added the kind but left the items people already had. Spec: ARCHITECTURE.md section 7.
--
-- Only a clear paragraph moves: longer than any one-line headline and more than one sentence ("... for hospitals. Led
-- ..."). It keeps its id, words and status, so nothing needs confirming again. Someone who already has a summary keeps
-- both items as they are, because only one summary prints.
UPDATE story_items
SET kind = 'summary'
WHERE kind = 'headline'
  AND length(json_extract(data, '$.text')) > 160
  AND json_extract(data, '$.text') LIKE '%. %'
  AND NOT EXISTS (SELECT 1 FROM story_items AS other WHERE other.kind = 'summary' AND other.status <> 'rejected');

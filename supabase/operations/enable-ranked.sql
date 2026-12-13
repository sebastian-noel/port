-- Only run after the exact deployment and database pass smoke checks.
update typing_private.settings set starts_paused=false where singleton and rule_version is not null
  and exists(select 1 from typing_private.passages p where p.rule_version=typing_private.settings.rule_version);

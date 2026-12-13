begin;
-- Seed a reviewed rule without enabling live starts.
insert into typing_private.rules(version,countdown_seconds,attempt_seconds,grace_seconds,minimum_wpm,minimum_accuracy) values (3,0,120,15,100,85) on conflict (version) do nothing;
insert into typing_private.passages (rule_version,id,body) values
  (3,'permanence-demo','permanence showed a rover that remembered where a ball went after it disappeared under a cup and drove to that location when asked'),
  (3,'permanence-awards','at knight hacks nine the permanence team took first place overall and won the nvidia and hugging face prizes with a rover that remembered objects'),
  (3,'permanence-team','sebastian noel built permanence with bill quach isabelle mathew and alejandro jaimes the rover used a phone camera and depth measurements to track objects'),
  (3,'recall-team','sebastian noel built recall with stevin george nicole bustos and chris ho their glasses captured moments users could find later by asking a question'),
  (3,'recall-results','recall placed second overall at hackusf the glasses paired a camera with a microphone to save sights and sounds together as searchable memories'),
  (3,'greghouse-telemetry','for greghouse sebastian built the cloud pipeline that sent live soil readings from a sensor to the browser so a virtual plant could react'),
  (3,'greghouse-award','greghouse placed third overall at bloomknights where the team showed how readings from a real plant changed the mood of its virtual twin'),
  (3,'greghouse-garden','sebastian added procedural maps and watering reminders to greghouse visitors could explore together and send a reminder when the real plant needed water'),
  (3,'tks-revenge-combat','for the roblox game tks revenge sebastian scripted enemy attacks and tuned where robots appeared he edited the demo to show both character classes'),
  (3,'dishdash-first-build','dishdash was the first project sebastian built outside class he learned javascript while his team built a recipe search around available ingredients'),
  (3,'bny-infrastructure','at bny sebastian used terraform to set up azure infrastructure for five financial services and added health checks so traffic could move around failures'),
  (3,'bny-caching','sebastian used redis caching at bny to cut database reads for fund queries by forty percent and ease the load on postgres during valuation'),
  (3,'bny-recovery','during his spring internship at bny sebastian built a python and docker pipeline that detected faults and restored financial services in under ninety seconds'),
  (3,'ucf-video-research','as an undergraduate researcher at ucf sebastian studied how video models could adapt to new footage by processing just three frames during each update'),
  (3,'graphics-programming-development','sebastian led ten developers building the graphics programming knights website and used docker and github actions to cut deployment time by twenty five percent'),
  (3,'graphics-programming-outreach','sebastian helped start graphics programming knights at ucf and served as secretary the group grew to at least two hundred members through campus outreach'),
  (3,'knight-hacks-mentorship','sebastian mentored four students through knight hacks kickstart and helped introduce students to the club through tabling and presentations as an outreach member'),
  (3,'knight-hacks-director','sebastian started in knight hacks outreach by introducing students to the club through presentations and social media he later became outreach director'),
  (3,'ucf-photogrammetry','during a research internship at ucf sebastian tested a photogrammetry workflow and turned photos into at least ten textured models for virtual reality'),
  (3,'fsec-voltage','at the florida solar energy center sebastian studied solar cell defects and trained a model that predicted voltage with seventy seven percent accuracy')
on conflict (rule_version,id) do nothing;
update typing_private.settings set rule_version=3 where singleton and starts_paused;
commit;

begin;
-- Seed a reviewed rule without enabling live starts.
insert into typing_private.rules values (1,3,120,15) on conflict (version) do nothing;
insert into typing_private.passages (rule_version,id,body) values
  (1,'permanence-demo','permanence showed a rover that remembered where a ball went after it disappeared under a cup and drove to that location when asked'),
  (1,'permanence-awards','at knight hacks nine the permanence team took first place overall and won the nvidia and hugging face prizes with a rover that remembered objects'),
  (1,'permanence-team','sebastian noel built permanence with bill quach isabelle mathew and alejandro jaimes the rover used a phone camera and depth measurements to track objects'),
  (1,'recall-team','sebastian noel built recall with stevin george nicole bustos and chris ho their glasses captured moments users could find later by asking a question'),
  (1,'recall-results','recall placed second overall at hackusf the glasses paired a camera with a microphone to save sights and sounds together as searchable memories'),
  (1,'greghouse-telemetry','for greghouse sebastian built the cloud pipeline that sent live soil readings from a sensor to the browser so a virtual plant could react'),
  (1,'greghouse-award','greghouse placed third overall at bloomknights where the team showed how readings from a real plant changed the mood of its virtual twin'),
  (1,'greghouse-garden','sebastian added procedural maps and watering reminders to greghouse visitors could explore together and send a reminder when the real plant needed water'),
  (1,'tks-revenge-combat','for the roblox game tks revenge sebastian scripted enemy attacks and tuned where robots appeared he edited the demo to show both character classes'),
  (1,'dishdash-first-build','dishdash was the first project sebastian built outside class he learned javascript while his team built a recipe search around available ingredients'),
  (1,'bny-infrastructure','at bny sebastian used terraform to set up azure infrastructure for five financial services and added health checks so traffic could move around failures'),
  (1,'bny-caching','sebastian used redis caching at bny to cut database reads for fund queries by forty percent and ease the load on postgres during valuation'),
  (1,'bny-recovery','during his spring internship at bny sebastian built a python and docker pipeline that detected faults and restored financial services in under ninety seconds'),
  (1,'ucf-video-research','as an undergraduate researcher at ucf sebastian studied how video models could adapt to new footage by processing just three frames during each update'),
  (1,'graphics-programming-development','sebastian led ten developers building the graphics programming knights website and used docker and github actions to cut deployment time by twenty five percent'),
  (1,'graphics-programming-outreach','sebastian helped start graphics programming knights at ucf and served as secretary the group grew to at least two hundred members through campus outreach'),
  (1,'knight-hacks-mentorship','sebastian mentored four students through knight hacks kickstart and helped introduce students to the club through tabling and presentations as an outreach member'),
  (1,'knight-hacks-director','sebastian started in knight hacks outreach by introducing students to the club through presentations and social media he later became outreach director'),
  (1,'ucf-photogrammetry','during a research internship at ucf sebastian tested a photogrammetry workflow and turned photos into at least ten textured models for virtual reality'),
  (1,'fsec-voltage','at the florida solar energy center sebastian studied solar cell defects and trained a model that predicted voltage with seventy seven percent accuracy')
on conflict (rule_version,id) do nothing;
update typing_private.settings set rule_version=1 where singleton and starts_paused;
commit;

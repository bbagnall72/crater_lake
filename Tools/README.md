# Tools

Python 3 CLIs and one PowerShell script that sit outside Unity. Built in Week 5 (see `docs/MILESTONES.md`). Specs in `docs/ENGINE_SPEC.md` section 10.

| Script | Day | Purpose |
|---|---|---|
| `deploy.ps1` | 3 | Batch-build the APK, install to the Quest 3, launch, stream Unity logcat, record build time |
| `validate.py` | 10, 25 | Content validator: ids, exits, objectives, VO coverage, Ron Gilbert art gate, Lua syntax |
| `ingest.py` | 23 | Process `Incoming/`: audio via ffmpeg (OGG, loudness, trim), GLB normalize + prefab stub, concept images |
| `gen_concepts.py` | 24 | Room brief → image variants → HTML contact sheet for approval |
| `gen_vo.py` | 24 | Yarn lines → ElevenLabs → `Incoming/VO_*.mp3` |
| `gen_model.py` | later | Approved concept → 3D generation API → `Incoming/MDL_*.glb` |

Conventions
- API keys in `Tools/.env` (gitignored). Never in scripts.
- Every script supports `--dry-run` and prints what it would do.
- Requirements pinned in `Tools/requirements.txt` once the first script exists.

# Omega Virtual OT 5.0 | Guided cases

Open the standalone HTML or the extracted `evidence/dashboard.html` in a desktop browser with WebGL. Select a trainee slot and choose **Kidney** or **Liver** under **Guided case**. Select **Start guided case**. The fixed assisted settings leave your standalone settings unchanged.

## Work through a case

1. **Identify three structures.** Pick the requested landmark on the 3D model. Rotate with the angle slider if needed. Kidney targets are the ureter, renal vein and renal artery. Liver targets are the gallbladder, smaller lobe and larger lobe. **Highlight target** illuminates the requested structure. The simulator clock stays paused during identification.
2. **Release the seam.** Choose **Begin release**. Drag the mint ring up to the guide and let go. Once traction stabilizes, select each amber target in order along the curved kidney seam or straight liver seam. If a simulated leak occurs, follow the pressure prompt. Select the grasper again after all nine links release. Choose **End & save** and **Continue to closure**.
3. **Close a separate pad.** Drag from each upper entry ring along the right semicircle to its lower exit in one continuous sweep. Assisted depth follows 2, 4, 6 and 3 model mm. Follow the arrows for two opposite loops, pulling right to tighten each. Choose **End & save** and **Review case**. The pad starts fresh. It does not inherit the organ mesh or physiology.

## Read the assessment

| Practice goal | How it is checked |
|---|---|
| Unaided identification | Three correct structure picks in three attempts with no highlights. Clicks on empty space do not count. |
| Controlled release | All nine links released with zero off-target cuts and zero simulated leaks. |
| Continuous closure | Four arcs and two loops completed with zero failed arcs and zero misses. |

Completion and goals are separate. Missing a goal does not block the next exercise. The review uses the completed runs for goals and includes retained partial attempts in simulated time and two-tool travel. The demonstration in `evidence/case.json` includes one early exit and a highlighted target. It earns two of three goals.

**Resume** by selecting the same slot and model in the same browser. A saved release unlocks closure. Ending an exercise early requires restarting that exercise. Identification and release share a single run. An interrupted attempt never unlocks closure.

**Export case JSON** saves the latest case for the selected slot and model, including attempts, samples and goals. Export before starting another case. Local history holds the latest 20 runs across all slots. Losing the release record resets the prerequisite. Slots are local filters, with no authentication. Browser privacy settings or moving the HTML file may prevent recovery. The case export is for review outside the simulator. The individual report export remains available for replay.

## Verification

Run these checks from the extracted source directory with Node and Python 3.10 or later.

```sh
node tests/cases.cjs
python tests/verify_case.py evidence
```

The browser tests use Playwright with Chromium and software WebGL. To repeat them on Linux, copy the extracted evidence directory to `out/results50`, then run `python tests/case_browser.py` and `python tests/handoff_browser.py`. The second test exercises standalone OBJ import and volume separation. The offline page runs local models. SOFA and Pulse worker tests run separately on Linux. The archive excludes third-party engine binaries.

Native Windows 11 W01–W04, signed installation and physical GPU performance remain open. The unsigned packaging check reused staged Windows binaries. See `docs/Windows.md`. These exercises use synthetic geometry and engineering metrics. They have no clinical validation.

## Self-review

I used the Fundamentals of Laparoscopic Surgery approach to discrete skills and Perfetto's ordered event traces as qualitative benchmarks. My first rating was 7/10. The initial guided view exposed unrelated import controls and reload could default to the wrong organ. I isolated guided controls, restored the most recent model by slot and checked the exported event sequence and needle depths independently. My revised rating is 8/10. The separate closure pad and limited history still constrain continuity.

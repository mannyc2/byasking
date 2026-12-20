/** The dashboard's exhibits, in the order the gallery lists them. */
import type { Exhibit } from "../core/exhibit.ts"
import { accountMenuExhibit } from "./cont-dashboard-account-menu.exhibit.ts"
import { appShellExhibit } from "./cont-dashboard-app-shell.exhibit.ts"
import { correctGradeExhibit } from "./cont-dashboard-correct-grade.exhibit.ts"
import { courseHeaderExhibit } from "./cont-dashboard-course-header.exhibit.ts"
import { evidenceListExhibit } from "./cont-dashboard-evidence-list.exhibit.ts"
import { filterBarExhibit } from "./cont-dashboard-filter-bar.exhibit.ts"
import { historyListExhibit } from "./cont-dashboard-history-list.exhibit.ts"
import { levelLadderExhibit } from "./cont-dashboard-level-ladder.exhibit.ts"
import { liveStatusExhibit } from "./cont-dashboard-live-status.exhibit.ts"
import { misconceptionsExhibit } from "./cont-dashboard-misconceptions.exhibit.ts"
import { navExhibit } from "./cont-dashboard-nav.exhibit.ts"
import { raiseLevelExhibit } from "./cont-dashboard-raise-level.exhibit.ts"
import { retentionCurveExhibit } from "./cont-dashboard-retention-curve.exhibit.ts"
import { skillMapExhibit } from "./cont-dashboard-skill-map.exhibit.ts"

export const DASHBOARD_EXHIBITS: ReadonlyArray<Exhibit> = [
  appShellExhibit,
  navExhibit,
  accountMenuExhibit,
  liveStatusExhibit,
  filterBarExhibit,
  courseHeaderExhibit,
  skillMapExhibit,
  levelLadderExhibit,
  raiseLevelExhibit,
  retentionCurveExhibit,
  evidenceListExhibit,
  misconceptionsExhibit,
  correctGradeExhibit,
  historyListExhibit
]

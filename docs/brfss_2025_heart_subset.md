# BRFSS 2025 Heart-Disease Subset — Data Dictionary

Source file: `data/processed/brfss_2025_heart_subset.csv`
Coverage: 356,158 records × 26 columns, numeric CDC codes exactly as published.
Authoritative reference: `data/raw/codebook25/extracted/codebook25_llcp-v2-508.html`
(LLCP 2025 Codebook Report, August 20, 2026) and the 2025 questionnaire.

## Outcome

`_MICHD` is the recommended primary target: "Respondents that have ever reported
having coronary heart disease (CHD) or myocardial infarction (MI)."

| Code | Meaning | Count |
|---|---|---:|
| 1 | Reported having MI or CHD (`CVDINFR4`=1 **or** `CVDCRHD4`=1) | 31,687 |
| 2 | Did not report MI or CHD (`CVDINFR4`=2 **and** `CVDCRHD4`=2) | 320,458 |
| missing | Either component is 7, 9, or missing | 4,013 |

Unweighted prevalence: 9.00%. Weighted prevalence (`_LLCPWT`): 6.75%.
`_MICHD` never takes the values 7 or 9 — only 1, 2, or missing.

### Leakage warning

`CVDINFR4` and `CVDCRHD4` are the **inputs** used to construct `_MICHD`. Never use
them as model features when `_MICHD` is the target; doing so leaks the label.
`CVDSTRK3` (stroke) is *not* an input to `_MICHD`; it is a separate cardiovascular
outcome. Use it for a separate stroke model, or as an optional comorbidity feature
only if that is a deliberate modeling choice.

## Survey design

| Variable | Description | Notes |
|---|---|---|
| `_LLCPWT` | Final respondent weight (landline + cell, raking) | All 356,158 values positive. Use for population-representative estimates. |
| `_STSTR` | Sample-design stratification variable | Numeric; not meaningful as a feature. |
| `_PSU` | Primary sampling unit (equal to annual sequence number) | Numeric; not meaningful as a feature. |

For weighted descriptive statistics, use `_LLCPWT`. For design-based variance
estimation, use the stratum (`_STSTR`) and PSU (`_PSU`) with an appropriate survey
package (e.g., R `survey`, Python `samplics`). Plain unweighted ML training is a
different exercise; document which convention you use.

## Demographics

| Variable | Description and coding |
|---|---|
| `SEXVAR` | Sex of respondent: 1 = Male, 2 = Female. No missing values. |
| `_AGEG5YR` | 14-level age group: 1 = 18–24, 2 = 25–29, 3 = 30–34, 4 = 35–39, 5 = 40–44, 6 = 45–49, 7 = 50–54, 8 = 55–59, 9 = 60–64, 10 = 65–69, 11 = 70–74, 12 = 75–79, 13 = 80+, **14 = Don't know/Refused/Missing** (6,682 records — treat as missing, not as an age group). |
| `_RACEGR3` | 1 = White only, non-Hispanic; 2 = Black only, non-Hispanic; 3 = Other race only, non-Hispanic; 4 = Multiracial, non-Hispanic; 5 = Hispanic; 9 = Don't know/Not sure/Refused; blank = missing. |
| `EDUCA` | Highest education: 1 = Never attended school or kindergarten only; 2 = Grades 1–8; 3 = Grades 9–11; 4 = Grade 12 or GED; 5 = College 1–3 years; 6 = College 4+ years; 9 = Refused; blank = missing. |
| `INCOME3` | Annual household income: 1 = <$10k; 2 = $10k–<$15k; 3 = $15k–<$20k; 4 = $20k–<$25k; 5 = $25k–<$35k; 6 = $35k–<$50k; 7 = $50k–<$75k; 8 = $75k–<$100k; 9 = $100k–<$150k; 10 = $150k–<$200k; 11 = $200k+; 77 = Don't know/Not sure; 99 = Refused; blank = missing. |
| `MARITAL` | 1 = Married; 2 = Divorced; 3 = Widowed; 4 = Separated; 5 = Never married; 6 = Member of an unmarried couple; 9 = Refused; blank = missing. |
| `_STATE` | State/territory FIPS code. 2025 covers **47 states, DC, Guam, and Puerto Rico** (50 FIPS codes; the CDC overview's "49 states" text is inconsistent with the file). California and the U.S. Virgin Islands collected no data, and Mississippi and Nevada did not meet inclusion thresholds. |

## Risk factors

| Variable | Description and coding |
|---|---|
| `_BMI5` | Body mass index **× 100** (two implied decimal places): 2478 = BMI 24.78. Missing when height/weight are unknown/refused. Do not use raw values as BMI. |
| `DIABETE4` | Ever told had diabetes: 1 = Yes; 2 = Yes, but only during pregnancy; 3 = No; 4 = No, pre-diabetes or borderline diabetes; 7 = Don't know/Not sure; 9 = Refused; blank = missing. For a binary "diabetes" feature, 1 is usually positive and 2/3/4 negative; 7/9/missing → missing. |
| `SMOKE100` | Smoked at least 100 cigarettes in entire life: 1 = Yes; 2 = No; 7 = Don't know/Not sure; 9 = Refused; blank = missing (18,254 records, reflecting skip patterns). |
| `_SMOKER3` | Four-level smoker status: 1 = Current every day; 2 = Current some days; 3 = Former; 4 = Never; 9 = Don't know/Refused/Missing. |
| `_TOTINDA` | Leisure-time physical activity in past 30 days: 1 = Had activity/exercise; 2 = No activity/exercise; 9 = Don't know/Refused/Missing. |
| `BPHIGH6` | Ever told high blood pressure: 1 = Yes; 2 = Yes, but only during pregnancy; 3 = No; 4 = Told borderline high / pre-hypertensive / elevated; 7 = Don't know/Not sure; 9 = Refused; blank = missing. |
| `_RFHYPE6` | Calculated high-blood-pressure status: **1 = No; 2 = Yes; 9 = Don't know/Refused/Missing.** Note the inversion relative to `DIABETE4` and `CVDINFR4`, where 1 = Yes. |
| `TOLDHI3` | Ever told blood cholesterol is high: 1 = Yes; 2 = No; 7 = Don't know/Not sure; 9 = Refused; blank = not asked because cholesterol was not checked. |
| `_RFCHOL3` | Calculated high-cholesterol status: 1 = No; 2 = Yes; 9 = Don't know/Refused/Missing; blank = cholesterol never checked. |

## Health status

| Variable | Description and coding |
|---|---|
| `GENHLTH` | General health: 1 = Excellent; 2 = Very good; 3 = Good; 4 = Fair; 5 = Poor; 7 = Don't know/Not sure; 9 = Refused; blank = missing. |
| `PHYSHLTH` | Days in past 30 when physical health was not good: 1–30 = number of days; 88 = None; 77 = Don't know/Not sure; 99 = Refused; blank = missing. |
| `MENTHLTH` | Days in past 30 when mental health was not good: 1–30 = number of days; 88 = None; 77 = Don't know/Not sure; 99 = Refused; blank = missing. |

## Sentinel-code handling

CDC uses out-of-range sentinel values instead of blanks for many items. Before
modeling, recode per variable; do not treat 7/9/77/88/99 as numeric measurements.

- 7 / 9 = Don't know / Refused (1-digit items).
- 77 / 99 = Don't know / Refused (2-digit items).
- 88 = "None" for the healthy-days items (`PHYSHLTH`, `MENTHLTH`) — this is a
  valid zero, not missing.
- `_AGEG5YR` = 14 means Don't know/Refused/Missing.
- `_MICHD` uses only 1/2/missing, never 7/9.

## Derived-variable redundancy

These pairs/triples encode the same information; choose one representation per
model to avoid collinearity and double-counting:

- `BPHIGH6` → `_RFHYPE6`
- `CHOLCHK3` + `TOLDHI3` → `_RFCHOL3` (`CHOLCHK3` is in the full CSV, not the subset)
- Smoking items → `_SMOKER3` (`SMOKE100` is retained as the lifetime-smoking item)
- `EXERANY2` → `_TOTINDA` (`EXERANY2` is in the full CSV, not the subset)

## Related files

- `data/processed/brfss_2025_llcp_full.csv` — all 283 variables, 356,158 rows.
- `data/raw/codebook25/extracted/codebook25_llcp-v2-508.html` — full codebook.
- `data/raw/docs/varlayout/llcp_varlayout_25_onecolumn.html` — column positions.
- `data/raw/docs/calculated_variables/2025-calculated-variables-version4-508.pdf` — calculated-variable SAS definitions.

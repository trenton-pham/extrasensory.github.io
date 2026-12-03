# Can Phone Sensors Detect How Much We Sit?

**Trenton Pham** · DSC 80 project, UC San Diego

## Introduction

In the [ExtraSensory study](http://extrasensory.ucsd.edu), 60 people carried their phones (and most wore a smartwatch) for about a week. An app recorded a 20-second sensor window about once a minute, and participants labeled what they were doing.

**Question:** How does sitting change over the day, and can phone sensors predict the share of an hour someone spends sitting?

The hourly dataset has 7,376 rows (one per participant-hour), built from 377,346 recordings. Key columns:

| Column | Description |
| --- | --- |
| `uuid` | Participant ID |
| `hour` | Start of the UTC clock hour |
| `recorded_windows` | Recordings in the hour |
| `label:SITTING` | Share of known windows labeled sitting (the prediction target) |
| `raw_acc:*`, `audio_naive:*` | Hourly averages of phone accelerometer and microphone features |
| `watch_acceleration:magnitude_stats:mean` | Average smartwatch acceleration |

## Data Cleaning and Exploratory Data Analysis

We combined the 60 participant files, averaged each person's recordings by clock hour, and stored each label as the share of windows where that label was known. If no window in the hour had a known label, the share stays missing instead of being set to 0. We converted `hour` to Pacific time to get hour of day and weekday.

CLEANED_HEAD

<iframe src="assets/sitting-share-histogram.html" width="800" height="600" frameborder="0"></iframe>

Most hours are either all sitting (20%) or no sitting (34%).

<iframe src="assets/activity-by-hour.html" width="800" height="600" frameborder="0"></iframe>

Sitting rises through the morning and stays at 56–68% from 10 a.m. to 5 p.m. Sleep peaks at 4 a.m.

Mean sitting share by day type and time of day:

SITTING_BY_PERIOD

## Assessment of Missingness

`label:DRINKING__ALCOHOL_` (missing in 79% of hours) could be NMAR if people report drinking differently while they are drinking. Separate diaries covering both drinking and non-drinking periods would help test this.

Smartwatch acceleration is missing in 31.1% of hours. We ran paired permutation tests within each participant:

- **Time of day:** 34.5% missing before 6 a.m. vs. 25.0% after (p = 0.0079). Missingness depends on time of day.
- **Recorded windows:** about 27.4% on both sides of the median (p = 0.98). No evidence of dependence.

<iframe src="assets/watch-missingness.html" width="800" height="600" frameborder="0"></iframe>

## Hypothesis Testing

- **Null:** Within each participant, weekday work hours (9–5) and evening hours (6–10 p.m.) have the same distribution of sitting share.
- **Alternative:** Sitting share is higher during work hours.
- **Statistic:** Mean work share minus mean evening share. We shuffle labels within participants 10,000 times.

The observed difference was 3.6 percentage points (64.3% vs. 60.7%), p = 0.0016. We reject the null at the 5% level. This is observational, so it says nothing about cause.

<iframe src="assets/hypothesis-null.html" width="800" height="600" frameborder="0"></iframe>

## Framing a Prediction Problem

We predict `label:SITTING` for each participant-hour. Since it is a number from 0 to 1, this is **regression**. We use **RMSE**, in percentage points, because it is in the target's units and penalizes large misses. The train/test split keeps each participant entirely on one side (80/20), so the test set contains only people the model never saw. Features are limited to hourly sensor averages, recording count, hour of day, and weekday, since all of these exist once the hour ends.

## Baseline Model

Linear regression on two quantitative magnetometer features (`raw_magnet` magnitude mean and std) plus hour of day. Missing sensor values are filled with the training mean for the same hour of day.

Test RMSE: **38.13** percentage points, R² = 0.206.

## Final Model

LightGBM on all sensor features, `recorded_windows`, hour of day, and weekday. Movement, sound, and watch signals should separate sitting from walking or sleeping better than a magnetometer can. We tuned `n_estimators` and `learning_rate` with 10-fold `GroupKFold`. The best settings were 500 trees and a learning rate of 0.01. XGBoost scored about the same (CV RMSE 31.06 vs. 31.04).

Test RMSE: **30.54** percentage points, R² = 0.491. That is an improvement on the baseline's 38.13 and 0.206.

## Fairness Analysis

Does the model do worse in hours where the smartwatch gave no reading?

- **Groups:** test hours with the watch reading missing vs. present.
- **Metric:** RMSE.
- **Null:** Within each participant, RMSE is the same for both groups.
- **Alternative:** RMSE is higher when the watch is missing.
- **Statistic:** RMSE(missing) − RMSE(present). We shuffle labels within participants 10,000 times at α = 0.05.

FAIRNESS_RESULT

<iframe src="assets/fairness-null.html" width="800" height="600" frameborder="0"></iframe>

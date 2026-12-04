# Can Phone Sensors Detect How Much We Sit?

**Trenton Pham** · DSC 80 project, UC San Diego

## Introduction

This project utilized the data from the [ExtraSensory study](http://extrasensory.ucsd.edu) at UC San Diego, where 60 people, containing students (undergraduate and graduate) and research assistants, carried their phones or smartwatches for approximately 1 week. The data was captured through the [ExtraSensory App](https://extrasensory.ucsd.edu/ExtraSensoryApp/), which recorded a 20-second sensor window in 1-minute intervals, along with participants labeling their tasks or positions.

The question I was interested in was how did sitting trends change throughout the day, and can phone sensors predict the share of an hour that someone spends sitting? Normally, in corporate, a 9-5 job mainly comprises of tasks that can be done while seated, while service sector 9-5 jobs revolve around standing and labor intensive tasks. However, at a public-university like UC San Diego, these trends may deviate from a typical 9-5 due to a multitude of factors: walking distance, class schedules, workload, and major.

## Data Cleaning and Exploratory Data Analysis

The original dataset contains 377,346 total rows across 60 participants, where a row represented each recorded minutes in 24 hours. However, to simplify this study, I converted the dataset from minutes into hours, where each person's recordings were averaged by clock hour and stored as the proportion of windows of where that label was known. If no window in the hour had a known label, the share was left missing instead of being set to 0. The new hourly dataset has 7,376 rows, one per participant-hour. 

Here is a brief overview of features after the hourly conversion:

| Column | Description |
| --- | --- |
| `uuid` | Participant ID |
| `hour` | Start of the UTC clock hour |
| `recorded_windows` | Recordings in the hour |
| `label:SITTING` | Share of known windows labeled sitting, the prediction target |
| `raw_acc:*`, `audio_naive:*` | Hourly averages of phone accelerometer and microphone features |
| `watch_acceleration:magnitude_stats:mean` | Average smartwatch acceleration |

The 60 hourly-participant files were then combined into a single `*.csv` file.  `hour` was then converted to Pacific time to get hour of day and weekday.

Below is a snippet of the cleaned dataframe summary in hours, where:
- `label:SITTING = 1`: the participant sat during all recorded windows with a known sitting label within that hour
- `label:SITTING = 0`: the participant didn't sit during any of the recorded windows with a known sitting label within that hour:

| uuid                                 | hour                      |   recorded_windows |   label:SITTING |   known_windows:SITTING |
|:-------------------------------------|:--------------------------|-------------------:|----------------:|------------------------:|
| 00EABED2-271D-49D8-B599-1D4A09240601 | 2015-10-05 21:00:00+00:00 |                 54 |        1        |                      54 |
| 00EABED2-271D-49D8-B599-1D4A09240601 | 2015-10-05 22:00:00+00:00 |                 60 |        1        |                      60 |
| 00EABED2-271D-49D8-B599-1D4A09240601 | 2015-10-05 23:00:00+00:00 |                 60 |        0.683333 |                      60 |
| 00EABED2-271D-49D8-B599-1D4A09240601 | 2015-10-06 00:00:00+00:00 |                 35 |        0        |                      35 |
| 00EABED2-271D-49D8-B599-1D4A09240601 | 2015-10-06 01:00:00+00:00 |                 60 |        0.9      |                      60 |

Next, I wanted to evaluate the distribution of sitting share:
<iframe src="assets/sitting-share-histogram.html" width="800" height="600" frameborder="0"></iframe>

The distribution of sitting share appears bimodal, where most hours fall under an extreme case. Given there was a sitting label, in 22% of hours, participants sat the whole time, and in 38% they never sat.

Lastly, I wanted to evaluate the temporal trends of 3 columns: sitting, sleep, and walking:
<iframe src="assets/activity-by-hour.html" width="800" height="600" frameborder="0"></iframe>

Sitting share rises through the morning and stays between 56% and 68% from 10 AM to 5 PM. Sleep peaks at 4 AM. Additionally, people sit more during work hours than in the evening on weekdays, and the two are about equal on weekends.

| Day     |   12-6 AM |   6-9 AM |   9 AM-5 PM |   5-10 PM |   10 PM-12 AM |
|:--------|----------:|---------:|------------:|----------:|--------------:|
| Weekday |     0.085 |    0.235 |       0.643 |     0.617 |         0.438 |
| Weekend |     0.117 |    0.167 |       0.567 |     0.573 |         0.494 |

## Assessment of Missingness

`label:DRINKING__ALCOHOL_` is missing in 79% of hours. It could be NMAR if people report drinking differently while they are drinking.

Smartwatch acceleration is missing in 31.1% of hours. Four permutation tests check whether that missingness depends on other columns.

The first two tests compare missing rates between 2 groups of hours. Each participant gets a missing rate in each group, and the test statistic is the absolute value of the mean difference between a participant's two rates. The null distribution comes from flipping the sign of each participant's difference at random, 9,999 times.

**Time of day**
- **Null hypothesis**: Smartwatch missingness does not depend on time of day. For each participant, the missing rate before 6 AM minus the rate from 6 AM onward is equally likely to be positive or negative.
- **Alternative hypothesis**: Participants' missing rates differ between hours before 6 AM and hours from 6 AM onward.
- **Result**: The average participant's missing rate was 34.5% of the time before 6 AM and 25.0% after, with a p-value of 0.0079. Therefore, we reject the null hypothesis at the 0.05 level, meaning there is sufficient evidence that smartwatch missingness depends on time of day.

<iframe src="assets/watch-missingness-time.html" width="800" height="600" frameborder="0"></iframe>

**Recorded windows**
- **Null hypothesis**: Smartwatch missingness does not depend on recording count. For each participant, the missing rate in hours with at least 59 recorded windows minus the rate in hours with fewer is equally likely to be positive or negative.
- **Alternative hypothesis**: Participants' missing rates differ between hours above and below the 59-window median.
- **Result**: The missing rate was about 27.4% on both sides of the 59-window cutoff (p = 0.98). Therefore, we fail to reject the null hypothesis at the 0.05 significance level, meaning there is no sufficient evidence that missingness depends on the number of windows recorded per hour.

<iframe src="assets/watch-missingness-windows.html" width="800" height="600" frameborder="0"></iframe>

The last two tests compare the full distribution of a categorical column between watch-missing and watch-present hours. The test statistic is the total variation distance (TVD), which is half the sum of the absolute differences in category shares. To build the null distribution, the test shuffles the missing labels among each participant's own hours 9,999 times, so each person keeps the same number of missing hours.

**Day of week**
- **Null hypothesis**: Within each participant, the day-of-week distribution is the same in watch-missing and watch-present hours.
- **Alternative hypothesis**: The day-of-week distribution differs between watch-missing and watch-present hours.
- **Result**: Saturday and Sunday make up 31.1% of watch-missing hours but 20.7% of watch-present hours. The observed TVD of 0.104 is about four times the average shuffled TVD of 0.026, and no shuffle reached it (p = 0.0001). Therefore, we reject the null at the 0.05 significance level, meaning there is sufficient evidence that smartwatch missingness depends on day of week.

<iframe src="assets/watch-missingness-day.html" width="800" height="600" frameborder="0"></iframe>

**Charging status**
- **Null hypothesis**: Within each participant, the share of plugged-in hours is the same between watch-missing and watch-present hours.
- **Alternative hypothesis**: The share of plugged-in hours differs between watch-missing and watch-present hours.
- **Result**: The phone was plugged in for 15.4% of watch-missing hours and 16.8% of watch-present hours. The observed TVD of 0.013 is below the average shuffled TVD of 0.024 (p = 0.95). Therefore, we fail to reject the null, meaning there is no sufficient evidence that smartwatch missingness depends on charging status.

An hour counts as plugged in when the phone was charging (AC, USB, or wireless) during at least half of its recordings. The dataset has no such field, so this cutoff is a choice made for this analysis.

<iframe src="assets/watch-missingness-charging.html" width="800" height="600" frameborder="0"></iframe>

Therefore, the missingness of watch readings are evidence against missing completely at random (MCAR), and consistent with missing at random (MAR).

Two caveats apply to the TVD tests. Shuffling individual hours treats a participant's hours as independent, but neighboring hours are correlated, so both p-values are likely too small. The day-of-week TVD is far above every shuffled value, so that result should hold. For charging, the correct p-value would likely be even larger than 0.95, so the fail-to-reject stands. Failing to reject also does not show that missingness and charging are independent, and a different plugged-in cutoff could change the result.

## Hypothesis Testing

I will be testing whether the mean sitting share in weekday work hours (9 AM to 5 PM) is greater than the mean sitting share in weekday evening hours (6 to 10 PM).

- **Null hypothesis.** For each participant, the difference between their mean sitting share in weekday work hours and in weekday evening hours is equally likely to be positive or negative.
- **Alternative hypothesis.** Sitting share is higher during work hours, meaning participants tend to sit less during evening hours.
- **Test statistic.** Each participant's mean work share minus their mean evening share, averaged across participants so that everyone counts equally. The null distribution comes from flipping the sign of each participant's difference at random, 9,999 times.

The mean participant difference was 5.0 percentage points (p = 0.046), so the null is rejected at the 0.05 level, though narrowly. Pooled across all hours, sitting share was 64.3% at work and 60.7% in the evening. Only 32 of the 60 participants sat more at work, so about half the participants account for the gap. The data are observational, so this does not show that work causes sitting.

<iframe src="assets/hypothesis-null.html" width="800" height="600" frameborder="0"></iframe>

## Framing a Prediction Problem

There are numerous approaches to framing a prediction problem with this specific data, where I could: 
1) Predict the proportion of `label:SITTING` for each participant hour using regression.
2) Convert the proportions into a binary classification problem using a hypothetical threshold (such as 0.5).
3) Use the original minute-based dataset of 377,346 rows, and do a binary classification.

For this specific prediction, I decided to go with option 1 for multiple reasons:
1) Running all 377,346 rows is extremely time consuming on my specific machine, and often ends up crashing my kernel. Sampling participants can also be an option and may be an option explored in the future, but I prefer conducting a prediction problem with the population data given the small number of participants.
2) I wanted to expand upon the hypothesis test done above, in order for the prediction problem to stay consistent with the overall project.

The error metric will be RMSE in percentage points, and the data will be randomly split by participants into 80% training and 20% testing using `scikit-learn`'s `GroupShuffleSplit`. Therefore, the test set contains only people the model never saw. 

## Baseline Model

The baseline is a linear regression on two quantitative magnetometer features, the `raw_magnet` magnitude mean (`raw_magnet:magnitude_stats:mean`) and standard deviation (`raw_magnet:magnitude_stats:std`), plus hour of day (`hour_of_day`). The pipeline imputes missing sensor values with the training mean given the hour of day. Hour of day enters as a single number, so the baseline fits one straight-line trend across the day and misses the daily cycle, where sitting climbs from 6% at 3 AM to 64% at noon and falls back to 41% by 11 PM. Predictions are clipped to [0, 1], since a sitting share cannot fall outside that range.

On the test set, its RMSE is 38.13 percentage points and R² is 0.206.

This baseline heavily suggests that the relationship between the feature set and outcome is not linear.

## Final Model

Now let's have some fun, shall we?

Before selecting the final model, I wanted to perform model selection via cross-validation on two ensemble boosting models: XGBoost and LightGBM. 

For the sake of time efficiency, I decided to choose LightGBM over XGBoost since the difference in cross-validation error is marginal, while resulting in extreme time savings (approximately 3-4x faster than XGBoost per training run), though XGBoost is also a valid modeling approach depending on modeling priorities.

The candidate features are all 228 sensor, phone-state, and temporal columns:
- `watch_acceleration:*`
- `discrete:*`, `raw_magnet:*`
- `raw_acc:*`, `audio_naive:*`
- `proc_gyro:*`
- `location:*`
- `watch_heading:*`
- `lf_measurements:*`
- `location_quick_features:*`
- `audio_properties:*`
- `recorded_windows`
- `hour_of_day`
- `weekday`

However, a feature set of 228 is very large, with many predictors contributing very little to the actual model prediction. Therefore, a selection step is included in the model's pipeline that ranks every feature by the total loss reduction from all of its node splits, and only the top 30 reach the final model. Since the selector sits inside the pipeline, each cross-validation fold ranks features using only its own training participants.

The 30 selected features come from these groups:

| Group | Features kept |
| --- | --- |
| `watch_acceleration` | 9 |
| `proc_gyro` | 5 |
| `raw_acc` | 4 |
| `location` | 3 |
| `audio_naive` | 3 |
| `audio_properties` | 2 |
| `lf_measurements` | 2 |
| `watch_heading` | 1 |
| `hour_of_day` | 1 |

No `discrete` (phone state), `raw_magnet`, `recorded_windows`, and `weekday` were selected. The smartwatch accelerometer (`watch_acceleration`) contributes the most features, along with the phone's processed gyroscope (`proc_gyro`), and the phone's raw accelerometer (`raw_acc`).

Hyperparameter tuning is passed through `GridSearchCV` with 10-fold `GroupKFold`. During the cross-validation, 43-44 participants were held out for training and 4-5 participants were held out for validation across 10 rounds. Here were the following parameters tuned:
- `n_estimators`: 500 fitted trees (sequentially)
- `learning_rate`: 0.01
- `subsample`: 0.6 (60% of rows)
- `colsample_bytree`: 0.3 (30% of columns)

The main purpose of these parameter tunings is to ensure that the model is as generalizable as possible. Specifically, taking a sample of rows and columns allows for greater reduction of variance and lower risk of overfitting to the training data.

As a result, the CV RMSE is 30.89 percentage points with an R² of 0.475.

With predictions clipped to [0, 1], its test RMSE is 30.90 percentage points and R² is 0.479, against RMSE 38.13 and R² 0.206 for the baseline. The model explains 47.9% of the variance in hourly sitting share. The other 52.1% includes label noise along with any signal the features or the model miss.

There are many factors to why the R² isn't necessarily the strongest here, with reasons I addressed at the beginning of the study that relates to generalizability. Especially for undergraduates, graduates, and research assistants, their day-to-day routines heavily vary and may not exactly provide the strongest correlation between participants.

## Fairness Analysis

For the fairness analysis, I wanted to compare the error differences between 2 groups: test hours where the watch reading is missing versus test hours where it is present. The main question is whether the model performs worse in hours where the smartwatch gave no reading?

- **Groups**: Test hours where the watch reading is missing, and test hours where it is present.
- **Metric**: RMSE in percentage points.
- **Null hypothesis**: Within each participant, RMSE is the same regardless of whether or not the smartwatch gave no reading.
- **Alternative hypothesis**: RMSE is higher when the watch reading is missing.
- **Test statistic**: RMSE for watch-missing hours minus RMSE for watch-present hours. The group labels are shuffled within each participant 9,999 times, at a 0.05 significance level.

As a result, RMSE was 35.8 percentage points in the 372 watch-missing hours and 28.9 in the 1,027 watch-present hours, a difference of 6.8 points. With a p-value of 0.57, we fail to reject the null hypothesis on the 0.05 significance level. Shuffling within participants keeps each person's count of watch-missing hours, so the null distribution centers near 7.0 points, about the same as the observed gap. This means most of the gap comes from which participants lose watch data, since those participants are harder to predict overall, rather than from the missing readings themselves.

A caveat to consider, similar to the missingness assessment, is that failing to reject does not show that the model is equally accurate for both groups. Shuffling hours treats neighboring hours as independent, which tends to make the p-value too small, so the true evidence for a gap is weaker than p = 0.57 suggests. With only 12 participants in the test set, the test cannot detect a modest within-person difference.

<iframe src="assets/fairness-null.html" width="800" height="600" frameborder="0"></iframe>

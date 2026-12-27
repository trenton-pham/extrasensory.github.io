# Can Phone Sensors Detect How Much We Sit?

**Trenton Pham** · Data Science @ UC San Diego · [My GitHub](https://github.com/trenton-pham) · [My LinkedIn](https://www.linkedin.com/in/trentonpham/)

## Introduction

This project utilized the data from the [ExtraSensory study](http://extrasensory.ucsd.edu) at UC San Diego, where 60 participants, containing students (undergraduate and graduate) and research assistants, carried their phones or smartwatches for approximately 1 week. The data was captured through the [ExtraSensory App](https://extrasensory.ucsd.edu/ExtraSensoryApp/), which recorded a 20-second sensor window in 1-minute intervals, along with participants labeling their tasks or positions.

The question I was interested in was how well phone and smartwatch sensors can predict the share of an hour that someone spends sitting. To get there, I first evaluated how sitting trends change throughout the day among participants. Normally, in corporate, a 9-to-5 mainly comprises of tasks that can be done while seated, while service sector jobs revolve around standing and labor intensive tasks. At a public-university like UC San Diego, these trends may deviate from a typical working lifestyle due to a multitude of factors: walking distance, class schedules, workload, and major.

**Why does this matter?**
Sitting for long periods of time is a common health concern, mainly for posture, blood circulation, and energy levels. If phone sensors are able to estimate sitting periods, an app could track it without asking for user-entries.

## Data Cleaning and Exploratory Data Analysis

The original dataset contains 377,346 total rows across 60 participants, where a row represented each and every recorded minute within the week. However, to simplify this study, I converted the dataset from minutes to hours, where each person's recordings were averaged by the clock hour and stored as a proportion of windows of where that label was known. If no window in the hour had a known label, the share was left missing instead of being set to 0. The new hourly dataset has 7,376 rows, one per participant-hour. 

Here is a brief overview of features after the hourly conversion:

| Column | Description |
| --- | --- |
| `uuid` | Participant ID |
| `hour` | Start of the UTC clock hour |
| `hour_of_day`, `weekday` | Pacific hour of day (0–23) and whether the day is Monday–Friday |
| `recorded_windows` | Recordings in the hour |
| `label:SITTING` | Share of known windows labeled sitting, the prediction target |
| `raw_acc:*`, `audio_naive:*` | Hourly averages of phone accelerometer and microphone features |
| `watch_acceleration:magnitude_stats:mean` | Average smartwatch acceleration |

The 60 hourly-participant files were combined into a single `*.csv` file.  `hour` was then converted to Pacific time to get hour of day and weekday.

Below is a snippet of the cleaned dataframe summary in hours, where:
- `label:SITTING = 1`: the participant sat during all recorded windows with a known sitting label within that hour
- `label:SITTING = 0`: the participant didn't sit during any of the recorded windows with a known sitting label within that hour:

| uuid                                 | hour                      |   hour_of_day | weekday   |   recorded_windows |   label:SITTING |   known_windows:SITTING |
|:-------------------------------------|:--------------------------|--------------:|:----------|-------------------:|----------------:|------------------------:|
| 00EABED2-271D-49D8-B599-1D4A09240601 | 2015-10-05 21:00:00+00:00 |            14 | True      |                 54 |        1        |                      54 |
| 00EABED2-271D-49D8-B599-1D4A09240601 | 2015-10-05 22:00:00+00:00 |            15 | True      |                 60 |        1        |                      60 |
| 00EABED2-271D-49D8-B599-1D4A09240601 | 2015-10-05 23:00:00+00:00 |            16 | True      |                 60 |        0.683333 |                      60 |
| 00EABED2-271D-49D8-B599-1D4A09240601 | 2015-10-06 00:00:00+00:00 |            17 | True      |                 35 |        0        |                      35 |
| 00EABED2-271D-49D8-B599-1D4A09240601 | 2015-10-06 01:00:00+00:00 |            18 | True      |                 60 |        0.9      |                      60 |

One EDA plot I explored was the distribution of sitting share:
<iframe src="assets/sitting-share-histogram.html" width="800" height="600" frameborder="0"></iframe>

The distribution of sitting share appears bimodal, where most hours fall under an extreme case. Given there was a sitting label, in 22% of hours, participants sat the whole time, and in 38% they never sat.

Another EDA plot I explored was the temporal trends of 3 columns: sitting, sleep, and walking:
<iframe src="assets/activity-by-hour.html" width="800" height="600" frameborder="0"></iframe>

Sitting share rises through the morning and stays between 56% and 68% from 10 AM to 5 PM. Sleep peaks at 4 AM. Additionally, people sit more during work hours (9 AM to 5 PM) than in the evening (6 to 10 PM) on weekdays, and the two are about equal on weekends.

Walking share remains relatively low in all hours compared to sitting and sleeping. Since walking serves as an essential function to day-to-day activities, participants might either have forgotten or saw no point in reporting walking activity. In the raw dataset, walking labels are missing in exactly the same minutes as sitting labels, so a separate gap in walking labels does not explain the low share. Walking that went unreported may instead be counted as not walking.

| Day     |   12-6 AM |   6-9 AM |   9 AM-5 PM |   5-6 PM |   6-10 PM |   10 PM-12 AM |
|:--------|----------:|---------:|------------:|---------:|----------:|--------------:|
| Weekday |     0.085 |    0.235 |       0.643 |    0.654 |     0.607 |         0.438 |
| Weekend |     0.117 |    0.167 |       0.567 |    0.608 |     0.564 |         0.494 |

The gap between weekday work hours and weekday evenings motivates the hypothesis test below.

## Assessment of Missingness

**Not Missing At Random (NMAR)**:
`label:DRINKING__ALCOHOL_` is missing in 79% of hours, which could be NMAR if participants report drinking differently while they are drinking. Potential metrics that explain the missingness would be a per-hour count of app prompts the participant ignored, or a self-reported "I was drinking but didn't log it" survey. With that data, the missingness would depend on observed columns, making it MAR. Additionally, participants who are drinking are less likely to touch the app due to numerous reasons, such as being out socially or being too drunk or hung over to report on the app.

**Missing Completely At Random (MCAR) vs. Missing At Random (MAR) Assessment**:
Smartwatch acceleration is missing in 31.1% of hours. Four permutation tests check whether that missingness depends on other columns.

The first two tests compare missing rates between 2 groups of hours. Each participant gets a missing rate in each group, and the test statistic is the absolute value of the mean difference between a participant's two rates. The null distribution comes from flipping the sign of each participant's difference at random, 9,999 times.

**Time of day**
- **Null hypothesis**: Smartwatch missingness does not depend on time of day. For each participant, the missing rate before 6 AM minus the rate from 6 AM onward is equally likely to be positive or negative.
- **Alternative hypothesis**: Participants' missing rates differ between hours before 6 AM and hours from 6 AM onward.
- **Result**: The average participant's missing rate was 34.5% of the time before 6 AM and 25.0% after, with a p-value of 0.0092. Therefore, we reject the null hypothesis at the 0.05 level, meaning there is sufficient evidence that smartwatch missingness depends on time of day.

<iframe src="assets/watch-missingness-time.html" width="800" height="600" frameborder="0"></iframe>

**Recorded windows**
- **Null hypothesis**: Smartwatch missingness does not depend on recording count. For each participant, the missing rate in hours with at least 59 recorded windows minus the rate in hours with fewer is equally likely to be positive or negative.
- **Alternative hypothesis**: Participants' missing rates differ between hours above and below the 59-window median.
- **Result**: The missing rate was about 27.4% on both sides of the 59-window cutoff (p = 0.98). Therefore, we fail to reject the null hypothesis at the 0.05 significance level, meaning there is no sufficient evidence that smartwatch missingness depends on the number of windows recorded per hour.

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
- **Result**: The phone was plugged in for 15.4% of watch-missing hours and 16.8% of watch-present hours. The observed TVD of 0.013 is below the average shuffled TVD of 0.024 (p = 0.94). Therefore, we fail to reject the null, meaning there is no sufficient evidence that smartwatch missingness depends on charging status.

An hour counts as plugged in when the phone was charging (AC, USB, or wireless) during at least half of its recordings. The dataset has no such field, so this cutoff is a choice made for this analysis.

<iframe src="assets/watch-missingness-charging.html" width="800" height="600" frameborder="0"></iframe>

Overall, the missingness of watch readings are evidence against missing completely at random (MCAR), and consistent with missing at random (MAR), though these tests cannot rule out NMAR.

Two caveats apply to the TVD tests. Shuffling individual hours treats a participant's hours as independent, but neighboring hours are correlated, so both p-values are likely too small. The day-of-week TVD is far above every shuffled value, so that result should hold. For charging, the correct p-value would likely be even larger than 0.94, so the fail-to-reject stands. Failing to reject also does not show that missingness and charging are independent, and a different plugged-in cutoff could change the result.

### Missingness in the Raw Minutes

The tests above use hourly data, which hides gaps inside and between hours. The raw files have three kinds of gaps: minutes with no recording, recordings with a missing sensor, and recordings with no sitting label.

| Clock hours | Count |
| --- | ---: |
| Between participants' first and last recordings | 13,559 |
| No recordings at all | 6,183 |
| Recorded, but never labeled for sitting | 799 |
| Partly labeled | 2,025 |
| Labeled for fewer than 10 minutes | 456 |

Hours with no recordings never appear in the hourly dataset. One participant's long break between recordings accounts for 2,755 of the empty hours. Without that participant, 32% of hours are empty. For the average participant, 50% of the time was labeled, 10% was recorded without a sitting label, and 40% was not recorded.

<iframe src="assets/raw-missingness-by-hour.html" width="800" height="600" frameborder="0"></iframe>

Smartwatch acceleration is fully missing in 31.1% of recorded hours and partly missing in another 29.0%. Sitting, standing, and walking labels are missing in exactly the same minutes, so walking has no extra label gap of its own.

**Watch gaps and sitting**
- **Null hypothesis**: For each participant, the missing rate in sitting minutes minus the rate in other labeled minutes is equally likely to be positive or negative.
- **Alternative hypothesis**: Participants' missing rates differ between sitting minutes and other labeled minutes.
- **Result**: Among the 56 participants with watch data, the average missing rate was 26.4% in sitting minutes and 34.0% in other minutes (p = 0.0016, using the same sign flips as the time-of-day test). Therefore, we reject the null at the 0.05 level, meaning watch gaps are related to the outcome being predicted. Part of the gap reflects sleep, when the watch is often off: without minutes spent lying down or sleeping, the rates are 26.4% and 30.4% (p = 0.026).

These tests are evidence against MCAR. They cannot separate MAR from NMAR, because that depends on values nobody recorded. The sensitivity check under Hypothesis Testing measures how much the missing labels could matter.

## Hypothesis Testing

I will be testing whether the mean sitting share in weekday work hours (9 AM to 5 PM) is greater than the mean sitting share in weekday evening hours (6 to 10 PM) at the 0.05 significance level.

- **Null hypothesis**: For each participant, the difference between their mean sitting share in weekday work hours and in weekday evening hours is equally likely to be positive or negative.
- **Alternative hypothesis**: Sitting share is higher during work hours, meaning participants tend to sit less during evening hours.
- **Test statistic**: Each participant's mean work share minus their mean evening share, averaged across participants so that everyone counts equally. The null distribution comes from flipping the sign of each participant's difference at random, 9,999 times. This is to ensure that the observations are paired and independent across participants.

The mean participant difference was 5.0 percentage points (p = 0.051), so we fail to reject the null at the 0.05 level, though narrowly. Pooled across all hours, sitting share was 64.3% at work and 60.7% in the evening. Only 32 of the 60 participants sat more at work, so the gap is not consistent across participants. The data are also observational, so even a significant result would not show that work causes sitting.

<iframe src="assets/hypothesis-null.html" width="800" height="600" frameborder="0"></iframe>

### Sensitivity to Missing Labels

The test above uses only labeled minutes, but the question is about whole hours. Worst-case bounds show how far the missing minutes could move the 5.0-point gap. The lowest gap assumes nobody sat in missing work minutes and everybody sat in missing evening minutes, and the highest gap assumes the reverse.

| Missing minutes included | Lowest gap (points) | Highest gap (points) |
| --- | ---: | ---: |
| Unlabeled minutes in hours with a label | -7.6 | 17.5 |
| + hours with no sitting label | -16.1 | 25.1 |
| + minutes not recorded | -28.3 | 35.1 |
| + hours with no recordings | -40.2 | 45.1 |

Every range includes zero, so the data cannot settle the direction without an assumption about the missing minutes. The chart below tries sitting rates between those extremes for unlabeled recorded minutes. The X marks the rates among labeled minutes.

<iframe src="assets/sitting-gap-sensitivity.html" width="800" height="600" frameborder="0"></iframe>

If unlabeled evening minutes match the labeled evening rate (60.7%), the gap falls to zero when participants sat in 38.7% of unlabeled work minutes, and reverses below that. The labeled work rate is 64.3%. If unlabeled minutes in both periods match the labeled rates, the gap is 4.6 points.

I also repeated the original test with a minimum number of labeled minutes per hour:

| Minimum labeled minutes | Gap (points) | p-value |
| ---: | ---: | ---: |
| 1 (original test) | 5.0 | 0.051 |
| 10 | 4.6 | 0.061 |
| 20 | 5.1 | 0.047 |
| 30 | 6.6 | 0.019 |
| 45 | 8.3 | 0.007 |

The decision at the 0.05 level changes with the cutoff. The original p-value is also so close to 0.05 that the random seed alone can change the decision: across 100 seeds it ranges from 0.045 to 0.055 and falls below 0.05 for 55 of them.

The cutoffs are exploratory and were not chosen in advance, so picking one because it is significant would be p-hacking. The original test remains the main result: a positive gap that is not robust enough to call.

## Framing a Prediction Problem

Now let's get into the fun stuff, shall we?

There are numerous approaches to framing a prediction problem with this specific data, where I could: 
1. Predict the proportion of `label:SITTING` for each participant hour using regression.
2. Convert the proportions into a binary classification problem using a hypothetical threshold (such as 0.5).
3. Use the original minute-based dataset of 377,346 rows, and do a binary classification.

For this specific prediction, I decided to go with option 1 for multiple reasons:
1. Running all 377,346 rows is extremely time-consuming on my specific machine, and often ends up crashing my kernel. Sampling participants can also be an option and may be an option explored in the future, but I prefer conducting a prediction problem with the population data given the small number of participants.
2. Converting the proportions into a binary classification makes bold assumptions regarding sitting trends, where any proportion higher than a threshold (e.g., 0.5) assumes that sitting was the main activity for that hour.
3. I wanted to expand upon the hypothesis test done above, in order for the prediction problem to stay consistent with the overall project.

Therefore, this is a regression problem.

The error metric will be RMSE in percentage points, since it is in the same units as the outcome, and it punishes highly deviated predictions more than mean absolute error (MAE). Penalizing large misses in prediction is useful when the outcome is in small units, such as proportions between 0 and 1. The data will be randomly split by participants into 80% training and 20% testing using `scikit-learn`'s `GroupShuffleSplit`. Therefore, the test set contains only participants the model never saw. 

Upon predicting `label:SITTING`, only the direct hourly sensor readings and the clock are known. This includes sensor averages (accelerometer, gyroscope, audio, location, smartwatch), phone state, recording count, and hour of day and weekday. Other self-reported activity labels such as `label:WALKING` or `label:SLEEPING` will not be included, since participants entered those at the same time as the sitting label. To ensure no leakage, no feature uses data from later hours, and the missing-value imputer learns hourly means from the training participants only.

## Baseline Model

The baseline is a multiple linear regression model with 3 quantitative features as the feature set; no ordinal or nominal features, so encoding is not needed. This includes two magnetometer features, the `raw_magnet` magnitude mean (`raw_magnet:magnitude_stats:mean`) and standard deviation (`raw_magnet:magnitude_stats:std`), plus hour of day (`hour_of_day`). The magnetometer is a deliberately simple phone-only signal. The magnitude of the magnetic field the phone reads changes near metal and electronics, such as a desk, laptop, or car, so it carries a weak hint of where the phone is. The pipeline imputes missing sensor values with the training mean given the hour of day. Hour of day enters as a single number, so the baseline fits one straight-line trend across the day and misses the daily cycle, where sitting climbs from 6% at 3 AM to 64% at noon and falls back to 41% by 11 PM. Predictions are clipped to [0, 1], since a sitting share cannot fall outside that range.

On the test set, its RMSE is 38.13 percentage points, and R² is 0.206.

This baseline is not good and can be improved upon, but it beats predicting the mean (R² = 0). The results of the linear model heavily suggests that the relationship between the current feature set and outcome is not linear.

## Final Model

For the final model, I chose an ensemble tree boosting method, LightGBM. LightGBM builds decision trees sequentially, each tree fitting the errors of the trees before it, and grows each tree leaf by leaf toward the split with the largest loss reduction.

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

However, a feature set of 228 is very large, with many predictors contributing very little to the actual model prediction. Therefore, a selection step is included in the model's pipeline that ranks every feature by the total loss reduction from all of its splits, and only the top 30 reach the final model. Since the selector sits inside the pipeline, each cross-validation fold ranks features using only its own training participants.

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

No `discrete` (phone state), `raw_magnet`, `recorded_windows`, or `weekday` were selected. The smartwatch accelerometer (`watch_acceleration`) contributes the most features, along with the phone's processed gyroscope (`proc_gyro`) and the phone's raw accelerometer (`raw_acc`).

On top of the 30 selected columns, the pipeline engineers two new features: a cyclical hour encoding and a motion ratio. They are built before imputation and skip the selector, so both always reach the model (33 columns in total):
- **`hour_sin` + `hour_cos`**: hour of day placed on a circle. The transformations allow for the day to wrap around, so 11 PM and 1 AM are neighbors with similarly low sitting shares. Compared to the raw `hour_of_day`, 11 PM and 1 AM are put at opposite ends, so a tree needs two splits to group late-night hours. On the circle, one split is enough. The goal of this transformation is to target the daily cycle that the baseline might have missed.
- **`wrist_to_phone_motion`**: smartwatch acceleration standard deviation divided by phone acceleration standard deviation. At a desk, the wrist may often move while the phone sits still in a pocket or on the table. When walking, both move together, so a high wrist-to-phone ratio matches the sitting pattern.

A third feature, a flag for hours with no smartwatch reading, was also tried. It ranked last of 34 features by gain (0.29%), and removing it did not raise the error, so it was dropped.

Hyperparameter tuning is passed through `GridSearchCV` with 10-fold `GroupKFold`. During the cross-validation, 43-44 participants were used for training, and 4-5 participants were held out for validation across 10 rounds. 

Here were the following parameters tuned with the chosen parameter highlighted:
- `n_estimators`: {400, 500, 600} - Number of trees fitted.
- `learning_rate`: {0.01, 0.05, 0.10} - Contribution of each newly fitted tree.
- `subsample`: {0.6, 0.8, 1.0} - Percentage of total rows in newly fitted trees.
- `colsample_bytree`: {0.3, 0.5, 0.8} - Percentage of total columns sampled in newly fitted trees.

The main purpose of these parameter tunings is to ensure that the model is as generalizable as possible. Specifically, taking a sample of rows and columns allows for greater reduction of variance and lower risk of overfitting to the training data.

As a result of cross-validation, the CV RMSE is 30.92 percentage points with the following parameters selected:
- `n_estimators`: `500`
- `learning_rate`: `0.01`
- `subsample`:  `0.8`
- `colsample_bytree`: `0.3`

With predictions clipped to [0, 1], its test RMSE is 30.88 percentage points and R² is 0.479, against RMSE 38.13 and R² 0.206 for the baseline. That is a drop of 7.25 percentage points in RMSE, and the model explains 47.9% of the variance in hourly sitting share, more than twice the baseline's share. The improvement comes from the nonlinear model and the wider sensor set, where boosted trees can follow the daily cycle and combine watch, gyroscope, and phone motion, which a straight line on two magnetometer features cannot. The other 52.1% includes label noise along with any signal the features or the model miss.

<iframe src="assets/actual-vs-predicted.html" width="800" height="600" frameborder="0"></iframe>

The model ranks hours in the right order but rarely commits to the extreme cases. Hours where the participant never sat get a median prediction of 16.9%, and hours where they sat the whole time get a median of 73.3%, so both ends are pulled toward the middle.

The engineered features themselves did not lower the error, since the same search reached a CV RMSE of 30.89 without them. A likely reason is that the trees already split `hour_of_day` finely, and the nine selected watch columns already carry most of the wrist-motion signal.

There are many factors to why the R² isn't necessarily the strongest here. Especially for undergraduates, graduates, and research assistants, their day-to-day routines heavily vary and may not exactly provide the strongest correlation between participants in terms of hourly activities. Additionally, signal data can be extremely noisy, containing high and low peaks that can further skew the hourly mean. Considering all potential noise factored into the data, a test R² of 0.479 represents a moderate relationship between my feature set and the outcome.

### Do Features and Labels Cover the Same Minutes?

Each sensor average uses every recorded minute, but sitting share uses only labeled minutes. In partly labeled hours, the features and the outcome describe different minutes. To measure the effect, I averaged the sensors over labeled minutes instead and compared the final pipeline using 10-fold cross-validation on the training participants, averaging errors over 3 seeds. The test set was not used.

| Sensor averages use | CV RMSE (points) |
| --- | ---: |
| All minutes (current model) | 31.01 |
| Labeled minutes in training only | 30.80 |
| Labeled minutes throughout | 30.44 |

An app would not know which minutes a person would label, so the last row measures the mismatch and is not a usable gain. The middle row is usable, but its improvement is less than two standard errors in participant mean squared error, so the final model stays as it is. The 31.01 differs slightly from the CV RMSE of 30.92 above because it pools all hours, clips predictions, and averages errors over 3 seeds.

### Why No Signal Filter?

Filters are common for sensor signals. A low-pass filter on an accelerometer isolates gravity, which shows how the device is tilted. A high-pass filter keeps body movement, and a band-pass filter can isolate walking rhythm. These filters need the original signal inside each 20-second window, sampled at 40 Hz on the phone and 25 Hz on the watch. The files used here contain one summary per window, usually a minute apart, which is too slow to capture movement.

The dataset already includes features that do similar work, such as acceleration energy in five frequency bands (0-0.5, 0.5-1, 1-3, 3-5, and above 5 Hz). Filtering also does not recover missing data. Building custom filters from the raw signal is a possible next step.

## Fairness Analysis

For the fairness analysis, I wanted to compare the error differences between 2 groups: test hours where the watch reading is missing versus test hours where it is present. The main question is whether the model performs worse in hours where the smartwatch gave no reading?

- **Groups**: Test hours where the watch reading is missing, and test hours where it is present.
- **Metric**: RMSE in percentage points.
- **Null hypothesis**: Within each participant, RMSE is the same regardless of whether or not the smartwatch gave no reading.
- **Alternative hypothesis**: RMSE is higher when the watch reading is missing.
- **Test statistic**: RMSE for watch-missing hours minus RMSE for watch-present hours. The group labels are shuffled within each participant 9,999 times, at a 0.05 significance level.

As a result, RMSE was 35.8 percentage points in the 372 watch-missing hours and 28.9 percentage points in the 1,027 watch-present hours, a difference of 6.9 points. With a p-value of 0.49, we fail to reject the null hypothesis on the 0.05 significance level. Shuffling within participants keeps each person's count of watch-missing hours, so the null distribution centers near 6.9 points, about the same as the observed gap. This means most of the gap comes from which participants lose watch data, since those participants are harder to predict overall, rather than from the missing readings themselves.

A caveat to consider, similar to the missingness assessment, is that failing to reject does not show that the model is equally accurate for both groups. Shuffling hours treats neighboring hours as independent, which tends to make the p-value too small, so the true evidence for a gap is weaker than what the p-value of 0.49 suggests. With only 12 participants in the test set, the test cannot detect a modest within-person difference.

<iframe src="assets/fairness-null.html" width="800" height="600" frameborder="0"></iframe>

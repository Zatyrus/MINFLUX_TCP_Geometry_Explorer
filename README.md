# MINFLUX TCP Geometry Explorer

How does the placement of excitation minima change the best attainable position precision, and how closely does a finite-photon estimator approach that bound? **v0.1.1** evaluates a planar target coordinate pattern (TCP) at a chosen emitter position and across the surrounding field.

## Open the explorer

Extract the project with its directories intact. Open **start.html** in a current desktop browser with JavaScript enabled, then choose **Open explorer**. The equations, plots and fonts load locally. Allow browser downloads to save a figure or its data. There is no installation or build step for the application. [Landing page](start.html) · [Direct entry](interactive/MINFLUX_TCP_geometry_explorer.html)

## Double the precision by changing one setting

1. In **Explore**, keep the triangle plus center, TCP diameter 100 nm, unit gains, zero background and doughnut size parameter 360 nm. The selected emitter is at (9, −8) nm.
2. With **100 photons**, the selected-position inspector reports **3.4623 nm** for the mean Cramér–Rao bound (CRB). Panel A1 maps that quantity across positions. A2 shows the orientation and relative axes of the local covariance ellipses.
3. Under **Excitation & photons**, set **Total photons N** to 400. At the same position the bound falls to **1.7311 nm**. Here the Fisher information grows in proportion to N, so the bound on coordinate spread scales as 1/√N.
4. For an example with sampled data, return N to 100. Open **Finite-N Monte Carlo**, keep 200 trials, seed 20170110 and the ±90 nm search domain. Select **Run simulation**. The default run gives 200 converged fits and about **3.6621 nm** RMS error per coordinate. That statistic includes bias and can differ from the local bound.
5. In **Export**, select the finite-photon panel, refresh its preview and save the SVG. **Save data** includes the trial-by-trial positions and counts. Save **Snapshot JSON** to repeat the configuration, seed and figure settings with **Load from JSON**.

## Work with the three scientific views

| View | Controls and interpretation |
| --- | --- |
| Explore | Move the emitter or edit spot coordinates and gains. The left plot shows a precision or isotropy map. The right plot shows covariance ellipses. The inspector reports the local result and any model warning. |
| Comparison | Copy A to B, change one parameter, then compare fields at matched coordinates. Emitter positions and acquisition settings can be linked independently. A difference uses B minus A. |
| Finite-N Monte Carlo | Inspect fitted positions, true emitter, sample mean and empirical or theoretical contours. Layer buttons choose which marks to show. The table reports bias, variance, mean squared error and intervals. |

**Calculations** shows field refinement and completed trials. **Display options** controls the active panel types. Hover over settings and result labels or values for their meanings. Use **Help** for interaction details and **Science** for the derivation. [User guide](docs/USER_GUIDE.html) · [Scientific walkthrough](docs/SCIENCE_WALKTHROUGH.html)

## Model and limits

A stationary emitter generates exposure counts from a multinomial distribution conditional on total N. The gain, optical profile and background are known. For regular positions, the mean CRB is the square root of half the trace of the inverse Fisher matrix. Its units are nm. A zero-probability exposure or loss of rank can make the ordinary inverse unavailable. A local bound alone cannot resolve global ambiguities.

Finite-photon fits use a bounded multistart search. Converged boundary or ambiguous fits contribute to the reported moments. The table separately gives failures, boundaries and competing maxima. Model context and the original experiment are described by Balzarotti et al., *Science* 355, 606–612 (2017). [Primary paper](https://doi.org/10.1126/science.aak9913)

## Figures, source data and checks

The exporter saves composed SVG and PNG figures and separate panel files via **Panels · ZIP**. It also provides a caption, model parameters and metadata. The **Save data** ZIP identifies panel order, coordinates, simulation flags, units and settings. **Export simulation JSON** on the Monte Carlo tab saves the numerical run itself.

## Regression tests

Run the JavaScript regression tests from the repository root with Node.js 24. The tests check how the local precision bound scales with photon count and reproduce the 200-trial localization experiment.

```sh
node --test tests/model.test.cjs
```

To report an issue, give the release, browser version, active configuration, exact emitter position and the setting that changed. Include a snapshot and, for Monte Carlo, the trial count, seed and search domain. [Browser model](src/model.js) · [Estimator](src/estimator.js)

## License

Apache License 2.0 covers first-party code, documentation and artwork. Bundled fonts, colormaps and software retain the terms listed in the notices. [License](LICENSE) · [Third-party notices](assets/licenses/THIRD_PARTY_NOTICES.md)

## AI assistance

AI tools assisted with implementation, documentation and regression tests. Human feedback informed revisions to the interface and figures.

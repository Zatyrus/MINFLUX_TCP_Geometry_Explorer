/* Display the same kernel calculation in the workspace and the standalone Science view. */
document.getElementById("runScienceExample").onclick = () => {
  const config = Editor.defaults(100);
  const at100 = MINFLUX.evaluate(9, -8, config);
  const at400 = MINFLUX.evaluate(9, -8, {...config, N:400});
  document.getElementById("scienceExampleResult").textContent = JSON.stringify({
    configuration: config, p: at100.p, J: at100.J, F_nm_minus2: at100.F, covariance_nm2: at100.cov,
    sigma_nm: at100.mean_sigma, isotropy: at100.isotropy,
    photon_scaling_ratio: at400.mean_sigma / at100.mean_sigma, expected_ratio: 0.5,
  }, null, 2);
};

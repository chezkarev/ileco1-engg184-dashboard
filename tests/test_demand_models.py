import unittest
from unittest.mock import patch
import numpy as np
import pandas as pd
from tools import build_demand as model

class ForecastCalendarTests(unittest.TestCase):
    def test_sarimax_forecasts_bridge_before_january(self):
        dates = pd.date_range('2021-01-01','2026-11-01',freq='MS')
        train = pd.Series(np.arange(len(dates))+100,index=dates)
        weather = pd.DataFrame({col:np.ones(len(dates)) for col in model.WEATHER},index=dates)
        calendar = pd.date_range('2021-01-01','2027-12-01',freq='MS')
        features = pd.DataFrame({'Holiday_Count':0,'Christmas_Period':0,'Days_In_Month':calendar.days_in_month},index=calendar)
        targets = pd.date_range('2027-01-01','2027-12-01',freq='MS')
        recorded = {}
        class Fitted:
            mle_retvals = {'converged':True}
            def forecast(self, steps, exog):
                recorded.update(steps=steps,dates=exog.index)
                return np.log(np.arange(1,steps+1))
        with patch.object(model,'SARIMAX') as mocked:
            mocked.return_value.fit.return_value=Fitted()
            result, converged=model.sarima(train,targets,dates[-1],weather,features)
        self.assertTrue(converged)
        self.assertEqual(recorded['steps'],13)
        self.assertEqual(recorded['dates'][0],pd.Timestamp('2026-12-01'))
        self.assertEqual(recorded['dates'][-1],pd.Timestamp('2027-12-01'))
        np.testing.assert_allclose(result,np.arange(2,14))

    def test_loglinear_counts_missing_elapsed_month(self):
        dates=pd.date_range('2021-01-01','2026-11-01',freq='MS')
        trend=np.arange(len(dates))
        train=pd.Series(np.exp(7+trend*.01),index=dates)
        targets=pd.date_range('2027-01-01','2027-12-01',freq='MS')
        actual=model.linear(train,targets)
        expected=np.exp(7+np.arange(72,84)*.01)
        np.testing.assert_allclose(actual,expected,rtol=1e-10)

if __name__=='__main__':unittest.main()

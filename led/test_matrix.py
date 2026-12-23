import unittest
from datetime import datetime, timezone
import matrix

class MatrixTests(unittest.TestCase):
    def test_layout(self):
        for width,height in [(64,32),(256,64)]:
            for i in range(40):
                lines=matrix.layout(width,"Norwood Junction","08:42",matrix.DEMO,"DEMO",i)
                dots=list(matrix.pixels(width,height,lines))
                self.assertTrue(dots)
                self.assertTrue(all(0<=x<width and 0<=y<height for x,y in dots))
    def test_feed(self):
        now=datetime(2026,12,23,7,0,tzinfo=timezone.utc)
        body={"type":"ok","generated_at":now.isoformat(),"live_data":{"type":"arriving"},"data":[{"departs":{"scheduled":now.isoformat(),"estimate":{"type":"forecast","at":now.isoformat()},"delay_minutes":0},"destination":{"name":"London Bridge"},"platform":{"type":"known","number":1,"source":"timetable"}}]}
        _,rows,live=matrix.normalize(body,now)
        self.assertTrue(live)
        self.assertEqual(rows[0],("07:00","London Bridge","-","ON TIME"))
        body["generated_at"]="2026-12-23T06:00:00Z"
        _,rows,live=matrix.normalize(body,now)
        self.assertFalse(live)
        self.assertEqual(rows[0][-1],"NO LIVE")
    def test_empty(self):
        self.assertIn("TRY AGAIN",[s for _,_,s in matrix.layout(64,"NWD","12:00",[],"OFFLINE")])
if __name__=="__main__": unittest.main()

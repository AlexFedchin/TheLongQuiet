#!/bin/sh
# Dev helper: close-up and overhead shots of the side POIs. sh scripts/dev/sitecams.sh <prefix>   (e.g. before / after)
P=${1:-shot}
B="debug&h=15&nohud"
node scripts/shots.mjs \
 ${P}_c_woodcamp "$B&lookat=woodcamp&ocam=-6,2.6,7" \
 ${P}_c_weather "$B&lookat=weather&ocam=-6.5,2.4,-1&ay=1.2" \
 ${P}_c_dock "$B&lookat=dock&ocam=-7,2.6,5" \
 ${P}_c_blind "$B&lookat=blind&ocam=4,2.4,7.5&ay=2.6" \
 ${P}_c_beaver "$B&lookat=beaver&ocam=6,3,4" \
 ${P}_c_homestead "$B&lookat=homestead&ocam=-4,2.6,7.5&ay=1.4" \
 ${P}_c_orecart "$B&lookat=orecart&ocam=5,2.4,4" \
 ${P}_c_burntruck "$B&lookat=burntruck&ocam=-4,3,6.5" \
 ${P}_t_woodcamp "$B&lookat=woodcamp&ocam=1,15,9" \
 ${P}_t_beaver "$B&lookat=beaver&ocam=1,13,8" \
 ${P}_t_homestead "$B&lookat=homestead&ocam=1,16,10" \
 ${P}_t_orecart "$B&lookat=orecart&ocam=1,13,8" \
 ${P}_t_burntruck "$B&lookat=burntruck&ocam=1,13,8"

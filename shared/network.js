// Illustrative timetable. Each duration is the travel time to the next city in minutes.
export const lines = [
  ['A', 'Coastal', 'Visakhapatnam|Anakapalle|Tuni|Rajahmundry|Eluru|Vijayawada', [50, 90, 135, 125, 65]],
  ['B', 'Godavari', 'Visakhapatnam|Tuni|Kakinada|Rajahmundry|Tanuku|Bhimavaram|Machilipatnam|Vijayawada', [135, 105, 75, 65, 55, 95, 85]],
  ['C', 'Coromandel', 'Vijayawada|Guntur|Ongole|Kavali|Nellore|Gudur|Chennai', [55, 130, 80, 65, 55, 155]],
  ['D', 'Eastern Hills', 'Visakhapatnam|Vizianagaram|Srikakulam|Palasa|Berhampur|Bhubaneswar|Cuttack', [75, 80, 95, 95, 180, 55]],
  ['E', 'Krishna', 'Hyderabad|Nalgonda|Suryapet|Kodad|Vijayawada|Eluru|Rajahmundry|Tuni|Visakhapatnam', [125, 75, 55, 95, 65, 125, 135, 135]],
  ['F', 'Rayalaseema', 'Hyderabad|Kurnool|Anantapur|Dharmavaram|Hindupur|Bengaluru', [220, 155, 50, 95, 130]],
  ['G', 'Seshachalam', 'Vijayawada|Guntur|Narasaraopet|Nandyal|Kadapa|Tirupati|Chittoor|Bengaluru', [55, 75, 180, 160, 155, 90, 170]],
  ['H', 'Deccan', 'Hyderabad|Warangal|Khammam|Kothagudem|Bhadrachalam', [160, 125, 95, 65]],
  ['J', 'Northern Star', 'Hyderabad|Karimnagar|Ramagundam|Mancherial|Adilabad|Nagpur', [175, 80, 55, 135, 170]],
  ['K', 'Western Ghats', 'Hyderabad|Sangareddy|Zaheerabad|Bidar|Kalaburagi|Solapur|Pune|Mumbai', [70, 65, 55, 95, 125, 230, 190]],
  ['L', 'Cauvery', 'Bengaluru|Hosur|Salem|Erode|Coimbatore|Palakkad|Thrissur|Kochi', [65, 165, 75, 105, 90, 110, 95]],
  ['M', 'Temple', 'Chennai|Kanchipuram|Vellore|Krishnagiri|Hosur|Bengaluru|Mysuru', [100, 85, 140, 70, 65, 190]],
  ['N', 'Marina', 'Chennai|Puducherry|Cuddalore|Chidambaram|Kumbakonam|Thanjavur|Tiruchirappalli|Madurai', [175, 55, 75, 115, 60, 75, 125]],
  ['P', 'Tirumala', 'Hyderabad|Kurnool|Nandyal|Kadapa|Tirupati|Chennai', [220, 100, 160, 155, 180]],
  ['R', 'Bay', 'Visakhapatnam|Rajahmundry|Vijayawada|Nellore|Tirupati|Chennai', [270, 180, 310, 135, 180]]
].map(([code, name, path, minutes]) => ({ code, name, cities: path.split('|'), minutes }))

export const cities = [...new Set(lines.flatMap(line => line.cities))].sort()
export const aliases = {
  Visakhapatnam: 'Vizag', Bengaluru: 'Bangalore', Hyderabad: 'Hyd', Rajahmundry: 'Rajamahendravaram',
  Mysuru: 'Mysore', Kochi: 'Cochin', Puducherry: 'Pondicherry', Tiruchirappalli: 'Trichy'
}
export function destinations(origin) {
  return cities.filter(city => city !== origin && lines.some(line =>
    line.cities.includes(origin) && line.cities.includes(city)))
}

const landmarks = {
  Visakhapatnam: ['RTC Complex', 'Maddilapalem', 'Gajuwaka'],
  Hyderabad: ['MGBS', 'Kukatpally', 'LB Nagar'],
  Vijayawada: ['Pandit Nehru Bus Station', 'Benz Circle'],
  Rajahmundry: ['RTC Bus Station', 'Morampudi Junction'],
  Tuni: ['Bus Station', 'Bypass Junction'],
  Bengaluru: ['Majestic', 'Madiwala', 'Electronic City'],
  Chennai: ['Koyambedu', 'Guindy'],
  Tirupati: ['Central Bus Station', 'Renigunta Junction'],
  Pune: ['Swargate', 'Wakad'],
  Mumbai: ['Dadar', 'Sion'],
  Mysuru: ['Suburban Bus Stand', 'Bannimantap'],
  Guntur: ['RTC Bus Station', 'Kothapet'],
  Kakinada: ['RTC Bus Station', 'Sarpavaram Junction'],
  Nellore: ['RTC Bus Station', 'Atmakur Bus Stand']
}
export function pointsFor(city) {
  return (landmarks[city] ?? ['Central Bus Station', 'Railway Station Road']).map(point => city + ' · ' + point)
}

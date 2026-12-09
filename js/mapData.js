/**
 * SkyRisk 3D — Hệ thống 3 Bản Đồ Chiến Thuật 3D:
 *  1. 'sky'            : Quần Đảo Bay (5 Đại Lục, 30 vùng)
 *  2. 'world'          : Bản Đồ Thế Giới Risk Cổ Điển (6 Châu Lục, 39 vùng)
 *  3. 'three_kingdoms' : Bản Đồ Tam Quốc Chí — Ngụy / Thục / Ngô (5 Đại Vùng, 39 vùng)
 */

export const PLAYER_COLORS = [
  { id: 0, name: 'Đỏ Rực', hex: '#ef4444', three: 0xef4444 },
  { id: 1, name: 'Xanh Dương', hex: '#3b82f6', three: 0x3b82f6 },
  { id: 2, name: 'Vàng Kim', hex: '#f59e0b', three: 0xf59e0b },
  { id: 3, name: 'Lục Bảo', hex: '#10b981', three: 0x10b981 },
  { id: 4, name: 'Tím Huyền', hex: '#a855f7', three: 0xa855f7 },
  { id: 5, name: 'Ngọc Lam', hex: '#06b6d4', three: 0x06b6d4 },
];

export const MAPS = {
  sky: {
    id: 'sky',
    name: 'Quần Đảo Bay (5 Đại Lục)',
    continents: [
      {
        id: 'frost', name: 'Bắc Băng Sơn', bonus: 3, color: '#93c5fd', biome: 'frost', y: 2.0,
        hull: [[-28,-28],[-22,-35],[-10,-37],[2,-35],[10,-30],[8,-23],[-2,-21],[-12,-22],[-22,-21],[-29,-24]],
        river: [[-18,-33],[-12,-29],[-6,-27],[1,-24]],
        description: 'Dãy núi băng phương Bắc (5 vùng), 2 cầu ải.',
      },
      {
        id: 'west', name: 'Tây Lâm Đại Ngàn', bonus: 5, color: '#4ade80', biome: 'forest', y: 1.2,
        hull: [[-40,-14],[-31,-17],[-20,-14],[-18,-5],[-21,3],[-19,13],[-27,19],[-37,17],[-43,8],[-40,-2]],
        river: [[-36,-12],[-31,-5],[-28,2],[-24,9],[-22,14]],
        description: 'Đại lục rừng rậm phía Tây (7 vùng) có sông Ngọc.',
      },
      {
        id: 'center', name: 'Trung Nguyên Đế Đô', bonus: 5, color: '#c084fc', biome: 'aether', y: 2.1,
        hull: [[-11,-12],[-1,-15],[9,-11],[12,-1],[9,9],[-1,12],[-10,8],[-13,-2]],
        river: [[-7,-10],[-2,-4],[2,2],[6,8]],
        description: 'Trung tâm thiên hạ (6 vùng), giao lộ 3 cầu ải.',
      },
      {
        id: 'east', name: 'Đông Phong Quần Sơn', bonus: 6, color: '#fde047', biome: 'wind', y: 1.5,
        hull: [[18,-23],[31,-25],[41,-16],[43,-3],[40,10],[33,20],[22,18],[18,8],[20,-2],[17,-12]],
        river: [[35,-20],[31,-10],[28,0],[30,10],[26,17]],
        description: 'Đại lục rộng lớn nhất phương Đông (8 vùng).',
      },
      {
        id: 'south', name: 'Nam Hải Hỏa Đảo', bonus: 2, color: '#f97316', biome: 'volcano', y: 0.9,
        hull: [[-14,22],[-3,20],[9,22],[14,29],[8,36],[-5,37],[-15,32]],
        river: null,
        description: 'Đảo núi lửa phía Nam (4 vùng), dễ phòng thủ.',
      },
    ],
    territories: [
      { id: 'frost_west', name: 'Ải Băng Tây', continent: 'frost', biome: 'frost', pos: [-22,2.0,-25], neighbors: ['west_n_gate','frost_peak','frost_valley'] },
      { id: 'frost_peak', name: 'Đỉnh Bạch Hạc', continent: 'frost', biome: 'frost', pos: [-16,2.0,-33], neighbors: ['frost_west','frost_lake','frost_valley'] },
      { id: 'frost_lake', name: 'Hồ Băng Vĩnh Cửu', continent: 'frost', biome: 'frost', pos: [-4,2.0,-33], neighbors: ['frost_peak','frost_valley','frost_east'] },
      { id: 'frost_valley', name: 'Thung Lũng Tuyết', continent: 'frost', biome: 'frost', pos: [-9,2.0,-24], neighbors: ['frost_west','frost_peak','frost_lake','frost_east'] },
      { id: 'frost_east', name: 'Ải Tuyết Đông', continent: 'frost', biome: 'frost', pos: [4,2.0,-26], neighbors: ['frost_lake','frost_valley','east_nw_gate'] },

      { id: 'west_n_gate', name: 'Ải Rừng Bắc', continent: 'west', biome: 'forest', pos: [-27,1.2,-12], neighbors: ['frost_west','west_deep','west_river','west_mid_gate'] },
      { id: 'west_deep', name: 'Thánh Địa Cổ Thụ', continent: 'west', biome: 'forest', pos: [-36,1.2,-8], neighbors: ['west_n_gate','west_river','west_mist'] },
      { id: 'west_river', name: 'Thung Lũng Sông Ngọc', continent: 'west', biome: 'forest', pos: [-30,1.2,-1], neighbors: ['west_n_gate','west_deep','west_mist','west_mid_gate','west_glade'] },
      { id: 'west_mid_gate', name: 'Đồng Quan Tây', continent: 'west', biome: 'forest', pos: [-22,1.2,-2], neighbors: ['west_n_gate','west_river','west_coral','center_w_gate'] },
      { id: 'west_mist', name: 'Làng Sương Mù', continent: 'west', biome: 'forest', pos: [-37,1.2,7], neighbors: ['west_deep','west_river','west_glade'] },
      { id: 'west_glade', name: 'Đồi Lá Phong', continent: 'west', biome: 'forest', pos: [-30,1.2,13], neighbors: ['west_river','west_mist','west_coral'] },
      { id: 'west_coral', name: 'Bến San Hô', continent: 'west', biome: 'coral', pos: [-22,1.2,11], neighbors: ['west_mid_gate','west_glade','south_w_gate'] },

      { id: 'center_w_gate', name: 'Tây Môn Quan', continent: 'center', biome: 'aether', pos: [-9,2.1,-3], neighbors: ['west_mid_gate','center_palace','center_plaza'] },
      { id: 'center_palace', name: 'Hoàng Thành', continent: 'center', biome: 'aether', pos: [-1,2.1,-10], neighbors: ['center_w_gate','center_tower','center_e_gate'] },
      { id: 'center_plaza', name: 'Quảng Trường Đế Chế', continent: 'center', biome: 'aether', pos: [-6,2.1,5], neighbors: ['center_w_gate','center_tower','center_s_gate'] },
      { id: 'center_tower', name: 'Đài Thiên Văn', continent: 'center', biome: 'aether', pos: [1,2.1,-1], neighbors: ['center_palace','center_plaza','center_e_gate','center_s_gate'] },
      { id: 'center_e_gate', name: 'Đông Môn Quan', continent: 'center', biome: 'aether', pos: [8,2.1,-5], neighbors: ['center_palace','center_tower','east_w_gate'] },
      { id: 'center_s_gate', name: 'Nam Môn Quan', continent: 'center', biome: 'aether', pos: [3,2.1,8], neighbors: ['center_plaza','center_tower','south_n_gate'] },

      { id: 'east_nw_gate', name: 'Ải Phong Bắc', continent: 'east', biome: 'wind', pos: [22,1.5,-18], neighbors: ['frost_east','east_spire','east_w_gate','east_ridge'] },
      { id: 'east_spire', name: 'Đỉnh Cối Xay', continent: 'east', biome: 'wind', pos: [34,1.5,-18], neighbors: ['east_nw_gate','east_ridge','east_cliff'] },
      { id: 'east_w_gate', name: 'Ải Hổ Lao', continent: 'east', biome: 'wind', pos: [22,1.5,-6], neighbors: ['center_e_gate','east_nw_gate','east_ridge','east_valley'] },
      { id: 'east_ridge', name: 'Sống Lưng Rồng', continent: 'east', biome: 'wind', pos: [31,1.5,-7], neighbors: ['east_nw_gate','east_spire','east_w_gate','east_cliff','east_valley'] },
      { id: 'east_cliff', name: 'Vách Đá Chim Ưng', continent: 'east', biome: 'wind', pos: [39,1.5,2], neighbors: ['east_spire','east_ridge','east_valley','east_harbor'] },
      { id: 'east_valley', name: 'Hẻm Núi Gió', continent: 'east', biome: 'wind', pos: [26,1.5,5], neighbors: ['east_w_gate','east_ridge','east_cliff','east_sw_gate','east_harbor'] },
      { id: 'east_sw_gate', name: 'Hải Cảng Đông', continent: 'east', biome: 'coral', pos: [23,1.5,14], neighbors: ['east_valley','east_harbor','south_e_gate'] },
      { id: 'east_harbor', name: 'Tháp Phong Linh', continent: 'east', biome: 'wind', pos: [34,1.5,14], neighbors: ['east_cliff','east_valley','east_sw_gate'] },

      { id: 'south_w_gate', name: 'Vịnh Ngọc Trai', continent: 'south', biome: 'coral', pos: [-10,0.9,26], neighbors: ['west_coral','south_n_gate','south_crater'] },
      { id: 'south_n_gate', name: 'Ải Hỏa Bắc', continent: 'south', biome: 'volcano', pos: [0,0.9,24], neighbors: ['center_s_gate','south_w_gate','south_crater','south_e_gate'] },
      { id: 'south_crater', name: 'Miệng Núi Lửa', continent: 'south', biome: 'volcano', pos: [-2,0.9,33], neighbors: ['south_w_gate','south_n_gate','south_e_gate'] },
      { id: 'south_e_gate', name: 'Hồ Dung Nham', continent: 'south', biome: 'volcano', pos: [9,0.9,28], neighbors: ['east_sw_gate','south_n_gate','south_crater'] },
    ],
    gateBridges: [
      ['frost_west','west_n_gate'], ['frost_east','east_nw_gate'],
      ['west_mid_gate','center_w_gate'], ['center_e_gate','east_w_gate'],
      ['center_s_gate','south_n_gate'], ['west_coral','south_w_gate'], ['east_sw_gate','south_e_gate'],
    ],
  },

  // ================== MAP 2: BẢN ĐỒ THẾ GIỚI (RISK CỔ ĐIỂN — 6 CHÂU LỤC, 39 VÙNG) ==================
  world: {
    id: 'world',
    name: 'Bản Đồ Thế Giới (Risk Cổ Điển)',
    continents: [
      {
        id: 'na', name: 'Bắc Mỹ', bonus: 5, color: '#fde047', biome: 'wind', y: 1.5,
        hull: [[-45,-26],[-36,-32],[-20,-33],[-12,-25],[-15,-14],[-22,-4],[-31,-1],[-38,-8],[-44,-16]],
        river: [[-33,-24],[-28,-16],[-26,-8]],
        description: 'Bắc Mỹ (8 vùng), nối sang Châu Âu, Nam Mỹ và Châu Á.',
      },
      {
        id: 'sa', name: 'Nam Mỹ', bonus: 2, color: '#fb7185', biome: 'forest', y: 1.2,
        hull: [[-30,4],[-20,6],[-14,15],[-17,27],[-24,35],[-31,30],[-33,17]],
        river: [[-28,11],[-22,14],[-17,15]],
        description: 'Nam Mỹ (4 vùng), dễ phòng thủ với chỉ 2 cửa ngõ.',
      },
      {
        id: 'eu', name: 'Châu Âu', bonus: 4, color: '#93c5fd', biome: 'frost', y: 1.8,
        hull: [[-9,-28],[1,-31],[11,-27],[12,-15],[5,-9],[-5,-10],[-11,-18]],
        river: [[-4,-22],[2,-18],[7,-14]],
        description: 'Châu Âu (5 vùng), nằm giữa Bắc Mỹ, Châu Phi và Châu Á.',
      },
      {
        id: 'af', name: 'Châu Phi', bonus: 3, color: '#f97316', biome: 'coral', y: 1.3,
        hull: [[-9,-2],[3,-3],[11,4],[10,18],[4,29],[-4,27],[-10,14]],
        river: [[4,-1],[5,8],[4,16]],
        description: 'Châu Phi (6 vùng), nối với Nam Mỹ, Châu Âu và Trung Đông.',
      },
      {
        id: 'as', name: 'Châu Á', bonus: 7, color: '#4ade80', biome: 'forest', y: 1.7,
        hull: [[16,-29],[32,-32],[45,-24],[46,-10],[40,2],[29,6],[18,1],[15,-12]],
        river: [[22,-18],[30,-12],[38,-8]],
        description: 'Châu Á (12 vùng), đại lục rộng lớn nhất với thưởng +7 quân.',
      },
      {
        id: 'oc', name: 'Châu Đại Dương', bonus: 2, color: '#c084fc', biome: 'coral', y: 1.0,
        hull: [[22,14],[35,13],[44,20],[42,31],[30,34],[21,26]],
        river: null,
        description: 'Châu Đại Dương (4 vùng), chỉ có 1 cửa ngõ lên Đông Nam Á!',
      },
    ],
    territories: [
      // Bắc Mỹ (8). Láng giềng trên đất liền lấy tự động từ biên giới thật; ở đây chỉ ghi tuyến vượt biển.
      { id: 'na_alaska', name: 'Alaska', continent: 'na', biome: 'frost', pos: [0,0,0], neighbors: ['as_kamchatka'] },
      { id: 'na_northwest', name: 'Tây Bắc Canada', continent: 'na', biome: 'frost', pos: [0,0,0], neighbors: ['na_greenland'] },
      { id: 'na_canada', name: 'Tây Canada', continent: 'na', biome: 'frost', pos: [0,0,0], neighbors: [] },
      { id: 'na_quebec', name: 'Đông Canada', continent: 'na', biome: 'frost', pos: [0,0,0], neighbors: ['na_greenland'] },
      { id: 'na_greenland', name: 'Greenland', continent: 'na', biome: 'frost', pos: [0,0,0], neighbors: ['na_northwest','na_quebec','eu_uk'] },
      { id: 'na_westus', name: 'Tây Hoa Kỳ', continent: 'na', biome: 'wind', pos: [0,0,0], neighbors: [] },
      { id: 'na_usa', name: 'Đông Hoa Kỳ', continent: 'na', biome: 'wind', pos: [0,0,0], neighbors: [] },
      { id: 'na_mexico', name: 'Mexico', continent: 'na', biome: 'coral', pos: [0,0,0], neighbors: ['sa_colombia'] },
      // Nam Mỹ (4)
      { id: 'sa_colombia', name: 'Colombia', continent: 'sa', biome: 'forest', pos: [0,0,0], neighbors: ['na_mexico'] },
      { id: 'sa_brazil', name: 'Brazil', continent: 'sa', biome: 'forest', pos: [0,0,0], neighbors: ['af_west'] },
      { id: 'sa_peru', name: 'Peru', continent: 'sa', biome: 'forest', pos: [0,0,0], neighbors: [] },
      { id: 'sa_argentina', name: 'Argentina', continent: 'sa', biome: 'wind', pos: [0,0,0], neighbors: [] },
      // Châu Âu (5)
      { id: 'eu_uk', name: 'Anh Quốc', continent: 'eu', biome: 'forest', pos: [0,0,0], neighbors: ['na_greenland','eu_north','eu_west'] },
      { id: 'eu_north', name: 'Bắc Âu', continent: 'eu', biome: 'frost', pos: [0,0,0], neighbors: ['eu_uk'] },
      { id: 'eu_west', name: 'Tây Âu', continent: 'eu', biome: 'forest', pos: [0,0,0], neighbors: ['eu_uk','af_north'] },
      { id: 'eu_south', name: 'Nam Âu', continent: 'eu', biome: 'coral', pos: [0,0,0], neighbors: ['af_egypt'] },
      { id: 'eu_east', name: 'Đông Âu', continent: 'eu', biome: 'frost', pos: [0,0,0], neighbors: ['as_mideast'] },
      // Châu Phi (6)
      { id: 'af_north', name: 'Bắc Phi', continent: 'af', biome: 'coral', pos: [0,0,0], neighbors: ['eu_west'] },
      { id: 'af_sahel', name: 'Sahel', continent: 'af', biome: 'coral', pos: [0,0,0], neighbors: [] },
      { id: 'af_egypt', name: 'Ai Cập', continent: 'af', biome: 'coral', pos: [0,0,0], neighbors: ['eu_south'] },
      { id: 'af_west', name: 'Tây Phi', continent: 'af', biome: 'coral', pos: [0,0,0], neighbors: ['sa_brazil','af_south'] },
      { id: 'af_congo', name: 'Congo', continent: 'af', biome: 'forest', pos: [0,0,0], neighbors: [] },
      { id: 'af_south', name: 'Nam Phi', continent: 'af', biome: 'wind', pos: [0,0,0], neighbors: [] },
      // Châu Á (12)
      { id: 'as_russia', name: 'Nga', continent: 'as', biome: 'frost', pos: [0,0,0], neighbors: [] },
      { id: 'as_siberia', name: 'Siberia', continent: 'as', biome: 'frost', pos: [0,0,0], neighbors: [] },
      { id: 'as_yakutsk', name: 'Yakutsk', continent: 'as', biome: 'frost', pos: [0,0,0], neighbors: [] },
      { id: 'as_kamchatka', name: 'Kamchatka', continent: 'as', biome: 'frost', pos: [0,0,0], neighbors: ['na_alaska','as_japan'] },
      { id: 'as_central', name: 'Trung Á', continent: 'as', biome: 'wind', pos: [0,0,0], neighbors: [] },
      { id: 'as_mongolia', name: 'Mông Cổ', continent: 'as', biome: 'wind', pos: [0,0,0], neighbors: [] },
      { id: 'as_mideast', name: 'Trung Đông', continent: 'as', biome: 'coral', pos: [0,0,0], neighbors: ['eu_east'] },
      { id: 'as_persia', name: 'Ba Tư', continent: 'as', biome: 'coral', pos: [0,0,0], neighbors: [] },
      { id: 'as_india', name: 'Ấn Độ', continent: 'as', biome: 'forest', pos: [0,0,0], neighbors: [] },
      { id: 'as_china', name: 'Trung Quốc', continent: 'as', biome: 'wind', pos: [0,0,0], neighbors: ['as_japan'] },
      { id: 'as_japan', name: 'Nhật Bản', continent: 'as', biome: 'aether', pos: [0,0,0], neighbors: ['as_kamchatka','as_china'] },
      { id: 'as_sea', name: 'Đông Nam Á', continent: 'as', biome: 'forest', pos: [0,0,0], neighbors: ['oc_indo'] },
      // Châu Đại Dương (4)
      { id: 'oc_indo', name: 'Indonesia', continent: 'oc', biome: 'forest', pos: [0,0,0], neighbors: ['as_sea','oc_wa','oc_ea'] },
      { id: 'oc_wa', name: 'Tây Úc', continent: 'oc', biome: 'coral', pos: [0,0,0], neighbors: ['oc_indo'] },
      { id: 'oc_ea', name: 'Đông Úc', continent: 'oc', biome: 'coral', pos: [0,0,0], neighbors: ['oc_indo','oc_nz'] },
      { id: 'oc_nz', name: 'New Zealand', continent: 'oc', biome: 'forest', pos: [0,0,0], neighbors: ['oc_ea'] },
    ],
    gateBridges: [
      ['na_greenland','eu_uk'], ['na_mexico','sa_colombia'], ['sa_brazil','af_west'],
      ['eu_west','af_north'], ['eu_south','af_egypt'], ['eu_east','as_russia'],
      ['af_egypt','as_mideast'], ['as_sea','oc_indo'],
    ],
  },

  // ================== MAP 3: BẢN ĐỒ TAM QUỐC CHÍ (5 ĐẠI VÙNG — NGỤY / THỤC / NGÔ, 39 VÙNG) ==================
  three_kingdoms: {
    id: 'three_kingdoms',
    name: 'Tam Quốc Chí (Ngụy – Thục – Ngô)',
    continents: [
      {
        id: 'wei', name: 'Bắc Ngụy (Ký – U Châu)', bonus: 4, color: '#60a5fa', biome: 'frost', y: 1.9,
        hull: [[-22,-30],[-6,-34],[15,-34],[30,-27],[26,-16],[10,-15],[-8,-16],[-24,-19]],
        river: [[-16,-22],[0,-21],[16,-22]],
        description: 'Đất căn bản của Tào Ngụy phương Bắc (7 vùng), kỵ binh hùng mạnh.',
      },
      {
        id: 'zhongyuan', name: 'Trung Nguyên (Lạc Dương)', bonus: 6, color: '#fbbf24', biome: 'aether', y: 2.1,
        hull: [[-16,-11],[4,-12],[22,-10],[25,0],[16,7],[-4,7],[-18,2]],
        river: [[-14,-6],[2,-5],[18,-4]],
        description: 'Trung tâm thiên hạ (6 vùng) với Hổ Lao Quan & Đồng Quan hiểm yếu.',
      },
      {
        id: 'shu', name: 'Tây Thục (Ích Châu)', bonus: 7, color: '#4ade80', biome: 'forest', y: 1.6,
        hull: [[-43,-12],[-28,-13],[-22,-2],[-23,14],[-31,26],[-43,22],[-45,6]],
        river: [[-38,-4],[-33,6],[-29,16]],
        description: 'Đất Thục hiểm trở (9 vùng), dễ thủ khó công với ải Kiếm Các.',
      },
      {
        id: 'jing', name: 'Kinh Châu (Ngã Tư Thiên Hạ)', bonus: 7, color: '#f97316', biome: 'wind', y: 1.3,
        hull: [[-15,12],[4,11],[12,21],[5,32],[-12,33],[-18,22]],
        river: [[-12,18],[-3,21],[7,22]],
        description: 'Binh gia tất tranh (7 vùng) — cửa ngõ nối Thục, Ngụy và Đông Ngô!',
      },
      {
        id: 'wu', name: 'Đông Ngô (Giang Đông)', bonus: 9, color: '#ef4444', biome: 'coral', y: 1.1,
        hull: [[18,10],[35,8],[44,17],[42,31],[28,36],[17,28]],
        river: [[22,16],[31,18],[39,21]],
        description: 'Giang Đông phú cường (10 vùng) với sông Trường Giang bảo hộ.',
      },
    ],
    territories: [
      // Bắc Ngụy (7). Láng giềng trên đất liền lấy tự động từ biên giới thật; ở đây chỉ ghi tuyến vượt biển.
      { id: 'tk_bingzhou', name: 'Tịnh Châu', continent: 'wei', biome: 'frost', pos: [0,0,0], neighbors: [] },
      { id: 'tk_ye', name: 'Nghiệp Thành', continent: 'wei', biome: 'wind', pos: [0,0,0], neighbors: [] },
      { id: 'tk_youzhou', name: 'U Châu', continent: 'wei', biome: 'frost', pos: [0,0,0], neighbors: [] },
      { id: 'tk_beiping', name: 'Bắc Bình', continent: 'wei', biome: 'frost', pos: [0,0,0], neighbors: [] },
      { id: 'tk_liaodong', name: 'Liêu Đông', continent: 'wei', biome: 'frost', pos: [0,0,0], neighbors: ['tk_pingyuan'] },
      { id: 'tk_pingyuan', name: 'Bình Nguyên', continent: 'wei', biome: 'wind', pos: [0,0,0], neighbors: ['tk_liaodong'] },
      { id: 'tk_puyang', name: 'Bộc Dương', continent: 'wei', biome: 'wind', pos: [0,0,0], neighbors: [] },
      // Trung Nguyên (6)
      { id: 'tk_changan', name: 'Trường An', continent: 'zhongyuan', biome: 'aether', pos: [0,0,0], neighbors: [] },
      { id: 'tk_tongguan', name: 'Đồng Quan', continent: 'zhongyuan', biome: 'aether', pos: [0,0,0], neighbors: [] },
      { id: 'tk_luoyang', name: 'Lạc Dương', continent: 'zhongyuan', biome: 'aether', pos: [0,0,0], neighbors: [] },
      { id: 'tk_hulao', name: 'Hổ Lao Quan', continent: 'zhongyuan', biome: 'aether', pos: [0,0,0], neighbors: [] },
      { id: 'tk_xuchang', name: 'Hứa Xương', continent: 'zhongyuan', biome: 'aether', pos: [0,0,0], neighbors: [] },
      { id: 'tk_xuzhou', name: 'Từ Châu', continent: 'zhongyuan', biome: 'wind', pos: [0,0,0], neighbors: [] },
      // Tây Thục (9)
      { id: 'tk_hanzhong', name: 'Hán Trung', continent: 'shu', biome: 'forest', pos: [0,0,0], neighbors: [] },
      { id: 'tk_jiange', name: 'Kiếm Các', continent: 'shu', biome: 'frost', pos: [0,0,0], neighbors: [] },
      { id: 'tk_chengdu', name: 'Thành Đô', continent: 'shu', biome: 'forest', pos: [0,0,0], neighbors: [] },
      { id: 'tk_baxian', name: 'Ba Quận', continent: 'shu', biome: 'forest', pos: [0,0,0], neighbors: [] },
      { id: 'tk_yongan', name: 'Vĩnh An', continent: 'shu', biome: 'forest', pos: [0,0,0], neighbors: [] },
      { id: 'tk_yuexi', name: 'Việt Tây', continent: 'shu', biome: 'frost', pos: [0,0,0], neighbors: [] },
      { id: 'tk_nanzhong', name: 'Nam Trung', continent: 'shu', biome: 'forest', pos: [0,0,0], neighbors: [] },
      { id: 'tk_zangke', name: 'Tường Kha', continent: 'shu', biome: 'forest', pos: [0,0,0], neighbors: [] },
      { id: 'tk_yongchang', name: 'Vĩnh Xương', continent: 'shu', biome: 'forest', pos: [0,0,0], neighbors: [] },
      // Kinh Châu (7)
      { id: 'tk_xiangyang', name: 'Tương Dương', continent: 'jing', biome: 'wind', pos: [0,0,0], neighbors: [] },
      { id: 'tk_fancheng', name: 'Phàn Thành', continent: 'jing', biome: 'wind', pos: [0,0,0], neighbors: [] },
      { id: 'tk_jiangling', name: 'Giang Lăng', continent: 'jing', biome: 'forest', pos: [0,0,0], neighbors: [] },
      { id: 'tk_chibi', name: 'Xích Bích', continent: 'jing', biome: 'volcano', pos: [0,0,0], neighbors: [] },
      { id: 'tk_wuling', name: 'Vũ Lăng', continent: 'jing', biome: 'forest', pos: [0,0,0], neighbors: [] },
      { id: 'tk_changsha', name: 'Trường Sa', continent: 'jing', biome: 'forest', pos: [0,0,0], neighbors: [] },
      { id: 'tk_lingling', name: 'Linh Lăng', continent: 'jing', biome: 'forest', pos: [0,0,0], neighbors: [] },
      // Đông Ngô (10)
      { id: 'tk_hefei', name: 'Hợp Phì', continent: 'wu', biome: 'wind', pos: [0,0,0], neighbors: [] },
      { id: 'tk_jianye', name: 'Kiến Nghiệp', continent: 'wu', biome: 'coral', pos: [0,0,0], neighbors: [] },
      { id: 'tk_chaisang', name: 'Sài Tang', continent: 'wu', biome: 'coral', pos: [0,0,0], neighbors: [] },
      { id: 'tk_luling', name: 'Lư Lăng', continent: 'wu', biome: 'forest', pos: [0,0,0], neighbors: [] },
      { id: 'tk_wu', name: 'Ngô Quận', continent: 'wu', biome: 'coral', pos: [0,0,0], neighbors: [] },
      { id: 'tk_kuaiji', name: 'Cối Kê', continent: 'wu', biome: 'coral', pos: [0,0,0], neighbors: [] },
      { id: 'tk_jianan', name: 'Kiến An', continent: 'wu', biome: 'coral', pos: [0,0,0], neighbors: [] },
      { id: 'tk_jiaozhou', name: 'Thương Ngô', continent: 'wu', biome: 'forest', pos: [0,0,0], neighbors: [] },
      { id: 'tk_panyu', name: 'Phiên Ngung', continent: 'wu', biome: 'coral', pos: [0,0,0], neighbors: [] },
      { id: 'tk_jiaozhi', name: 'Giao Chỉ', continent: 'wu', biome: 'forest', pos: [0,0,0], neighbors: [] },
    ],
    gateBridges: [
      ['tk_bingzhou','tk_changan'], ['tk_ye','tk_hulao'], ['tk_puyang','tk_xuzhou'],
      ['tk_changan','tk_hanzhong'], ['tk_yongan','tk_jiangling'],
      ['tk_tongguan','tk_xiangyang'], ['tk_xuchang','tk_fancheng'],
      ['tk_xuchang','tk_hefei'], ['tk_xuzhou','tk_hefei'], ['tk_chibi','tk_chaisang'],
    ],
  },

  // ================== MAP 4: CHÂU ÂU (VÁN NHANH — 5 VÙNG LỚN, 24 VÙNG) ==================
  europe: {
    id: 'europe',
    name: 'Châu Âu (Ván Nhanh)',
    continents: [
      { id: 'west', name: 'Tây Âu', bonus: 3, color: '#60a5fa', biome: 'forest', y: 0, hull: [], description: 'Tây Âu (5 vùng): Iberia, Pháp, Benelux, Anh và Ireland.' },
      { id: 'north', name: 'Bắc Âu', bonus: 4, color: '#a5f3fc', biome: 'frost', y: 0, hull: [], description: 'Bắc Âu (6 vùng): bán đảo Scandinavia, Iceland và vùng Baltic.' },
      { id: 'central', name: 'Trung Âu', bonus: 5, color: '#fbbf24', biome: 'wind', y: 0, hull: [], description: 'Trung Âu (5 vùng): ngã tư của lục địa, giáp mọi vùng lớn.' },
      { id: 'south', name: 'Nam Âu', bonus: 2, color: '#f97316', biome: 'coral', y: 0, hull: [], description: 'Nam Âu (4 vùng): Ý và bán đảo Balkan.' },
      { id: 'east', name: 'Đông Âu', bonus: 4, color: '#4ade80', biome: 'forest', y: 0, hull: [], description: 'Đông Âu (4 vùng): đồng bằng rộng từ Romania tới Nga.' },
    ],
    territories: [
      { id: 'eur_iberia', name: 'Iberia', continent: 'west', biome: 'coral', pos: [0,0,0], neighbors: [] },
      { id: 'eur_france', name: 'Pháp', continent: 'west', biome: 'forest', pos: [0,0,0], neighbors: [] },
      { id: 'eur_benelux', name: 'Benelux', continent: 'west', biome: 'wind', pos: [0,0,0], neighbors: [] },
      { id: 'eur_britain', name: 'Anh Quốc', continent: 'west', biome: 'forest', pos: [0,0,0], neighbors: ['eur_france','eur_benelux','eur_ireland','eur_iceland'] },
      { id: 'eur_ireland', name: 'Ireland', continent: 'west', biome: 'forest', pos: [0,0,0], neighbors: ['eur_britain'] },
      { id: 'eur_iceland', name: 'Iceland', continent: 'north', biome: 'frost', pos: [0,0,0], neighbors: ['eur_britain','eur_norway'] },
      { id: 'eur_norway', name: 'Na Uy', continent: 'north', biome: 'frost', pos: [0,0,0], neighbors: ['eur_iceland','eur_denmark'] },
      { id: 'eur_sweden', name: 'Thụy Điển', continent: 'north', biome: 'frost', pos: [0,0,0], neighbors: ['eur_denmark','eur_finland','eur_baltic'] },
      { id: 'eur_finland', name: 'Phần Lan', continent: 'north', biome: 'frost', pos: [0,0,0], neighbors: ['eur_sweden','eur_baltic'] },
      { id: 'eur_denmark', name: 'Đan Mạch', continent: 'north', biome: 'wind', pos: [0,0,0], neighbors: ['eur_norway','eur_sweden'] },
      { id: 'eur_baltic', name: 'Baltic', continent: 'north', biome: 'forest', pos: [0,0,0], neighbors: ['eur_sweden','eur_finland'] },
      { id: 'eur_germany', name: 'Đức', continent: 'central', biome: 'forest', pos: [0,0,0], neighbors: [] },
      { id: 'eur_alps', name: 'Thụy Sĩ – Áo', continent: 'central', biome: 'frost', pos: [0,0,0], neighbors: [] },
      { id: 'eur_poland', name: 'Ba Lan', continent: 'central', biome: 'wind', pos: [0,0,0], neighbors: [] },
      { id: 'eur_czech', name: 'Séc – Slovakia', continent: 'central', biome: 'forest', pos: [0,0,0], neighbors: [] },
      { id: 'eur_hungary', name: 'Hungary – Croatia', continent: 'central', biome: 'wind', pos: [0,0,0], neighbors: [] },
      { id: 'eur_italy', name: 'Ý', continent: 'south', biome: 'coral', pos: [0,0,0], neighbors: ['eur_greece'] },
      { id: 'eur_balkan', name: 'Balkan', continent: 'south', biome: 'forest', pos: [0,0,0], neighbors: [] },
      { id: 'eur_greece', name: 'Hy Lạp – Albania', continent: 'south', biome: 'coral', pos: [0,0,0], neighbors: ['eur_italy'] },
      { id: 'eur_bulgaria', name: 'Bulgaria', continent: 'south', biome: 'wind', pos: [0,0,0], neighbors: [] },
      { id: 'eur_romania', name: 'Romania – Moldova', continent: 'east', biome: 'forest', pos: [0,0,0], neighbors: [] },
      { id: 'eur_ukraine', name: 'Ukraina', continent: 'east', biome: 'wind', pos: [0,0,0], neighbors: [] },
      { id: 'eur_belarus', name: 'Belarus', continent: 'east', biome: 'forest', pos: [0,0,0], neighbors: [] },
      { id: 'eur_russia', name: 'Nga (phía Tây)', continent: 'east', biome: 'frost', pos: [0,0,0], neighbors: [] },
    ],
    gateBridges: [],
  },
};

// Bản đồ địa lý thật (Thế Giới, Tam Quốc, Châu Âu): toạ độ vùng theo dữ liệu Natural Earth, mặt đất phẳng một độ cao,
// hai vùng có chung biên giới thật thì nối nhau. Dữ liệu mỗi map nằm ở js/geo/<id>.js và chỉ tải khi cần.
export const GEO_LAND_Y = 0;
export const GEO_MAP_IDS = ['world', 'three_kingdoms', 'europe'];

function linkBothWays(m) {
  const byId = new Map(m.territories.map((t) => [t.id, t]));
  for (const t of m.territories) {
    for (const nId of t.neighbors) {
      const n = byId.get(nId);
      if (n && !n.neighbors.includes(t.id)) n.neighbors.push(t.id);
    }
  }
}

function insideFlat(flat, x, z) {
  let inside = false;
  for (let i = 0, j = flat.length - 2; i < flat.length; j = i, i += 2) {
    const ax = flat[i], az = flat[i + 1], bx = flat[j], bz = flat[j + 1];
    if ((az > z) !== (bz > z) && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside;
  }
  return inside;
}

function applyGeo(m, geo) {
  m.geo = geo;
  m.continents.forEach((c) => { c.y = GEO_LAND_Y; });
  const byId = new Map(m.territories.map((t) => [t.id, t]));
  for (const t of m.territories) {
    const g = geo.territories[t.id];
    if (g) t.pos = [g.pos[0], GEO_LAND_Y, g.pos[1]];
  }
  for (const [a, b] of geo.landAdjacency) {
    const ta = byId.get(a);
    if (ta && byId.has(b) && !ta.neighbors.includes(b)) ta.neighbors.push(b);
  }
  linkBothWays(m);
  // A link between two territories without a shared border is only kept when it crosses the sea
  // (drawn as a ferry route). Links running purely over land are dropped.
  const rings = [...Object.values(geo.territories).flatMap((g) => g.shapes), ...geo.neutral].map((s) => s.outer);
  const isLand = (x, z) => rings.some((r) => insideFlat(r, x, z));
  const land = new Set(geo.landAdjacency.map((p) => [...p].sort().join('|')));
  const halfW = (geo.bounds[1] - geo.bounds[0]) / 2;
  for (const t of m.territories) {
    t.neighbors = t.neighbors.filter((nId) => {
      const n = byId.get(nId);
      if (!n || land.has([t.id, nId].sort().join('|'))) return true;
      const [ax, , az] = t.pos, [bx, , bz] = n.pos;
      if (Math.abs(bx - ax) > halfW) return true; // wraps around the map edge: sea route
      const steps = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.5);
      for (let i = 1; i < steps; i++) if (!isLand(ax + ((bx - ax) * i) / steps, az + ((bz - az) * i) / steps)) return true;
      return false;
    });
  }
}

// Load a geo map's data on first use (no-op for the floating-islands map or once loaded)
const geoLoading = {};
export function loadMapGeo(mapId) {
  const m = MAPS[mapId];
  if (!m || m.geo || !GEO_MAP_IDS.includes(mapId)) return Promise.resolve(m);
  geoLoading[mapId] ??= import(`./geo/${mapId}.js`).then((mod) => {
    applyGeo(m, mod.default);
    return m;
  });
  return geoLoading[mapId];
}

// Đảm bảo mọi cạnh nối đối xứng hai chiều trên mọi bản đồ
Object.values(MAPS).forEach(linkBothWays);

// Export mảng live thay đổi theo bản đồ đang chọn (tương thích hoàn toàn với engine & AI!)
export let ACTIVE_MAP_ID = 'sky';
export const CONTINENTS = [];
export const TERRITORIES = [];
export const GATE_BRIDGES = [];

export function setActiveMap(mapId) {
  const m = MAPS[mapId] || MAPS.sky;
  ACTIVE_MAP_ID = m.id;
  CONTINENTS.length = 0;
  CONTINENTS.push(...m.continents);
  TERRITORIES.length = 0;
  TERRITORIES.push(...m.territories);
  GATE_BRIDGES.length = 0;
  GATE_BRIDGES.push(...m.gateBridges);
  return m;
}

// Mặc định nạp Quần Đảo Bay
setActiveMap('sky');

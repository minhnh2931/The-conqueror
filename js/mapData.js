/**
 * SkyRisk 3D — Hệ thống 3 Bản Đồ Chiến Thuật 3D:
 *  1. 'sky'            : Quần Đảo Bay (5 Đại Lục, 30 vùng)
 *  2. 'world'          : Bản Đồ Thế Giới Risk Cổ Điển (6 Châu Lục, 30 vùng)
 *  3. 'three_kingdoms' : Bản Đồ Tam Quốc Chí — Ngụy / Thục / Ngô (5 Đại Vùng, 28 vùng)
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

  // ================== MAP 2: BẢN ĐỒ THẾ GIỚI (RISK CỔ ĐIỂN — 6 CHÂU LỤC, 30 VÙNG) ==================
  world: {
    id: 'world',
    name: 'Bản Đồ Thế Giới (Risk Cổ Điển)',
    continents: [
      {
        id: 'na', name: 'Bắc Mỹ', bonus: 4, color: '#fde047', biome: 'wind', y: 1.5,
        hull: [[-45,-26],[-36,-32],[-20,-33],[-12,-25],[-15,-14],[-22,-4],[-31,-1],[-38,-8],[-44,-16]],
        river: [[-33,-24],[-28,-16],[-26,-8]],
        description: 'Bắc Mỹ (5 vùng), nối sang Châu Âu, Nam Mỹ và Châu Á.',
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
        description: 'Châu Phi (5 vùng), nối với Nam Mỹ, Châu Âu và Trung Đông.',
      },
      {
        id: 'as', name: 'Châu Á', bonus: 6, color: '#4ade80', biome: 'forest', y: 1.7,
        hull: [[16,-29],[32,-32],[45,-24],[46,-10],[40,2],[29,6],[18,1],[15,-12]],
        river: [[22,-18],[30,-12],[38,-8]],
        description: 'Châu Á (7 vùng), đại lục rộng lớn nhất với thưởng +6 quân.',
      },
      {
        id: 'oc', name: 'Châu Đại Dương', bonus: 2, color: '#c084fc', biome: 'coral', y: 1.0,
        hull: [[22,14],[35,13],[44,20],[42,31],[30,34],[21,26]],
        river: null,
        description: 'Châu Đại Dương (4 vùng), chỉ có 1 cửa ngõ lên Đông Nam Á!',
      },
    ],
    territories: [
      // Bắc Mỹ (5)
      { id: 'na_alaska', name: 'Alaska', continent: 'na', biome: 'frost', pos: [-40,1.5,-22], neighbors: ['na_canada','na_usa','as_siberia'] },
      { id: 'na_canada', name: 'Canada', continent: 'na', biome: 'frost', pos: [-29,1.5,-26], neighbors: ['na_alaska','na_greenland','na_usa'] },
      { id: 'na_greenland', name: 'Greenland', continent: 'na', biome: 'frost', pos: [-17,1.5,-26], neighbors: ['na_canada','eu_uk'] },
      { id: 'na_usa', name: 'Hoa Kỳ', continent: 'na', biome: 'wind', pos: [-31,1.5,-14], neighbors: ['na_alaska','na_canada','na_mexico'] },
      { id: 'na_mexico', name: 'Mexico', continent: 'na', biome: 'coral', pos: [-26,1.5,-5], neighbors: ['na_usa','sa_colombia'] },
      // Nam Mỹ (4)
      { id: 'sa_colombia', name: 'Colombia', continent: 'sa', biome: 'forest', pos: [-26,1.2,9], neighbors: ['na_mexico','sa_brazil','sa_peru'] },
      { id: 'sa_brazil', name: 'Brazil', continent: 'sa', biome: 'forest', pos: [-19,1.2,16], neighbors: ['sa_colombia','sa_peru','sa_argentina','af_west'] },
      { id: 'sa_peru', name: 'Peru', continent: 'sa', biome: 'forest', pos: [-28,1.2,20], neighbors: ['sa_colombia','sa_brazil','sa_argentina'] },
      { id: 'sa_argentina', name: 'Argentina', continent: 'sa', biome: 'wind', pos: [-24,1.2,30], neighbors: ['sa_brazil','sa_peru'] },
      // Châu Âu (5)
      { id: 'eu_uk', name: 'Anh Quốc', continent: 'eu', biome: 'forest', pos: [-7,1.8,-22], neighbors: ['na_greenland','eu_north','eu_west'] },
      { id: 'eu_north', name: 'Bắc Âu', continent: 'eu', biome: 'frost', pos: [2,1.8,-26], neighbors: ['eu_uk','eu_west','eu_east'] },
      { id: 'eu_west', name: 'Tây Âu', continent: 'eu', biome: 'forest', pos: [-4,1.8,-14], neighbors: ['eu_uk','eu_north','eu_south','af_north'] },
      { id: 'eu_south', name: 'Nam Âu', continent: 'eu', biome: 'coral', pos: [4,1.8,-13], neighbors: ['eu_west','eu_east','af_egypt'] },
      { id: 'eu_east', name: 'Đông Âu', continent: 'eu', biome: 'frost', pos: [8,1.8,-21], neighbors: ['eu_north','eu_south','as_russia','as_mideast'] },
      // Châu Phi (5)
      { id: 'af_north', name: 'Bắc Phi', continent: 'af', biome: 'coral', pos: [-5,1.3,3], neighbors: ['eu_west','af_egypt','af_west','af_congo'] },
      { id: 'af_egypt', name: 'Ai Cập', continent: 'af', biome: 'coral', pos: [5,1.3,3], neighbors: ['eu_south','af_north','af_congo','as_mideast'] },
      { id: 'af_west', name: 'Tây Phi', continent: 'af', biome: 'coral', pos: [-6,1.3,13], neighbors: ['sa_brazil','af_north','af_congo','af_south'] },
      { id: 'af_congo', name: 'Congo', continent: 'af', biome: 'forest', pos: [4,1.3,14], neighbors: ['af_north','af_egypt','af_west','af_south'] },
      { id: 'af_south', name: 'Nam Phi', continent: 'af', biome: 'wind', pos: [1,1.3,24], neighbors: ['af_west','af_congo'] },
      // Châu Á (7)
      { id: 'as_russia', name: 'Nga', continent: 'as', biome: 'frost', pos: [22,1.7,-24], neighbors: ['eu_east','as_siberia','as_mideast','as_china'] },
      { id: 'as_siberia', name: 'Siberia', continent: 'as', biome: 'frost', pos: [37,1.7,-24], neighbors: ['as_russia','as_china','as_japan','na_alaska'] },
      { id: 'as_mideast', name: 'Trung Đông', continent: 'as', biome: 'coral', pos: [20,1.7,-10], neighbors: ['eu_east','af_egypt','as_russia','as_india'] },
      { id: 'as_india', name: 'Ấn Độ', continent: 'as', biome: 'forest', pos: [26,1.7,-2], neighbors: ['as_mideast','as_china','as_sea'] },
      { id: 'as_china', name: 'Trung Quốc', continent: 'as', biome: 'wind', pos: [34,1.7,-12], neighbors: ['as_russia','as_siberia','as_india','as_sea','as_japan'] },
      { id: 'as_japan', name: 'Nhật Bản', continent: 'as', biome: 'aether', pos: [43,1.7,-12], neighbors: ['as_siberia','as_china'] },
      { id: 'as_sea', name: 'Đông Nam Á', continent: 'as', biome: 'forest', pos: [36,1.7,-1], neighbors: ['as_india','as_china','oc_indo'] },
      // Châu Đại Dương (4)
      { id: 'oc_indo', name: 'Indonesia', continent: 'oc', biome: 'forest', pos: [29,1.0,17], neighbors: ['as_sea','oc_wa','oc_ea'] },
      { id: 'oc_wa', name: 'Tây Úc', continent: 'oc', biome: 'coral', pos: [26,1.0,26], neighbors: ['oc_indo','oc_ea'] },
      { id: 'oc_ea', name: 'Đông Úc', continent: 'oc', biome: 'coral', pos: [36,1.0,24], neighbors: ['oc_indo','oc_wa','oc_nz'] },
      { id: 'oc_nz', name: 'New Zealand', continent: 'oc', biome: 'forest', pos: [39,1.0,30], neighbors: ['oc_ea'] },
    ],
    gateBridges: [
      ['na_greenland','eu_uk'], ['na_mexico','sa_colombia'], ['sa_brazil','af_west'],
      ['eu_west','af_north'], ['eu_south','af_egypt'], ['eu_east','as_russia'],
      ['af_egypt','as_mideast'], ['as_sea','oc_indo'],
    ],
  },

  // ================== MAP 3: BẢN ĐỒ TAM QUỐC CHÍ (5 ĐẠI VÙNG — NGỤY / THỤC / NGÔ, 28 VÙNG) ==================
  three_kingdoms: {
    id: 'three_kingdoms',
    name: 'Tam Quốc Chí (Ngụy – Thục – Ngô)',
    continents: [
      {
        id: 'wei', name: 'Bắc Ngụy (Ký – U Châu)', bonus: 5, color: '#60a5fa', biome: 'frost', y: 1.9,
        hull: [[-22,-30],[-6,-34],[15,-34],[30,-27],[26,-16],[10,-15],[-8,-16],[-24,-19]],
        river: [[-16,-22],[0,-21],[16,-22]],
        description: 'Đất căn bản của Tào Ngụy phương Bắc (6 vùng), kỵ binh hùng mạnh.',
      },
      {
        id: 'zhongyuan', name: 'Trung Nguyên (Lạc Dương)', bonus: 5, color: '#fbbf24', biome: 'aether', y: 2.1,
        hull: [[-16,-11],[4,-12],[22,-10],[25,0],[16,7],[-4,7],[-18,2]],
        river: [[-14,-6],[2,-5],[18,-4]],
        description: 'Trung tâm thiên hạ (6 vùng) với Hổ Lao Quan & Đồng Quan hiểm yếu.',
      },
      {
        id: 'shu', name: 'Tây Thục (Ích Châu)', bonus: 4, color: '#4ade80', biome: 'forest', y: 1.6,
        hull: [[-43,-12],[-28,-13],[-22,-2],[-23,14],[-31,26],[-43,22],[-45,6]],
        river: [[-38,-4],[-33,6],[-29,16]],
        description: 'Đất Thục hiểm trở (5 vùng), dễ thủ khó công với ải Kiếm Các.',
      },
      {
        id: 'jing', name: 'Kinh Châu (Ngã Tư Thiên Hạ)', bonus: 4, color: '#f97316', biome: 'wind', y: 1.3,
        hull: [[-15,12],[4,11],[12,21],[5,32],[-12,33],[-18,22]],
        river: [[-12,18],[-3,21],[7,22]],
        description: 'Binh gia tất tranh (5 vùng) — cửa ngõ nối Thục, Ngụy và Đông Ngô!',
      },
      {
        id: 'wu', name: 'Đông Ngô (Giang Đông)', bonus: 5, color: '#ef4444', biome: 'coral', y: 1.1,
        hull: [[18,10],[35,8],[44,17],[42,31],[28,36],[17,28]],
        river: [[22,16],[31,18],[39,21]],
        description: 'Giang Đông phú cường (6 vùng) với sông Trường Giang bảo hộ.',
      },
    ],
    territories: [
      // Bắc Ngụy (6)
      { id: 'tk_bingzhou', name: 'Tịnh Châu', continent: 'wei', biome: 'frost', pos: [-16,1.9,-24], neighbors: ['tk_ye','tk_changan'] },
      { id: 'tk_ye', name: 'Nghiệp Thành', continent: 'wei', biome: 'wind', pos: [-2,1.9,-25], neighbors: ['tk_bingzhou','tk_youzhou','tk_pingyuan','tk_hulao'] },
      { id: 'tk_youzhou', name: 'U Châu', continent: 'wei', biome: 'frost', pos: [12,1.9,-30], neighbors: ['tk_ye','tk_beiping','tk_pingyuan'] },
      { id: 'tk_beiping', name: 'Bắc Bình', continent: 'wei', biome: 'frost', pos: [24,1.9,-25], neighbors: ['tk_youzhou','tk_pingyuan'] },
      { id: 'tk_pingyuan', name: 'Bình Nguyên', continent: 'wei', biome: 'wind', pos: [14,1.9,-20], neighbors: ['tk_ye','tk_youzhou','tk_beiping','tk_puyang'] },
      { id: 'tk_puyang', name: 'Bộc Dương', continent: 'wei', biome: 'wind', pos: [21,1.9,-17], neighbors: ['tk_pingyuan','tk_xuzhou'] },
      // Trung Nguyên (6)
      { id: 'tk_changan', name: 'Trường An', continent: 'zhongyuan', biome: 'aether', pos: [-12,2.1,-5], neighbors: ['tk_bingzhou','tk_tongguan','tk_hanzhong'] },
      { id: 'tk_tongguan', name: 'Đồng Quan', continent: 'zhongyuan', biome: 'aether', pos: [-4,2.1,-4], neighbors: ['tk_changan','tk_luoyang','tk_xiangyang'] },
      { id: 'tk_luoyang', name: 'Lạc Dương', continent: 'zhongyuan', biome: 'aether', pos: [4,2.1,-6], neighbors: ['tk_tongguan','tk_hulao','tk_xuchang'] },
      { id: 'tk_hulao', name: 'Hổ Lao Quan', continent: 'zhongyuan', biome: 'aether', pos: [11,2.1,-6], neighbors: ['tk_ye','tk_luoyang','tk_xuchang','tk_xuzhou'] },
      { id: 'tk_xuchang', name: 'Hứa Xương', continent: 'zhongyuan', biome: 'aether', pos: [8,2.1,3], neighbors: ['tk_luoyang','tk_hulao','tk_xuzhou','tk_fancheng','tk_hefei'] },
      { id: 'tk_xuzhou', name: 'Từ Châu', continent: 'zhongyuan', biome: 'wind', pos: [20,2.1,-2], neighbors: ['tk_puyang','tk_hulao','tk_xuchang','tk_hefei'] },
      // Tây Thục (5)
      { id: 'tk_hanzhong', name: 'Hán Trung', continent: 'shu', biome: 'forest', pos: [-30,1.6,-8], neighbors: ['tk_changan','tk_jiange','tk_chengdu'] },
      { id: 'tk_jiange', name: 'Kiếm Các', continent: 'shu', biome: 'frost', pos: [-38,1.6,-2], neighbors: ['tk_hanzhong','tk_chengdu'] },
      { id: 'tk_chengdu', name: 'Thành Đô', continent: 'shu', biome: 'forest', pos: [-35,1.6,8], neighbors: ['tk_hanzhong','tk_jiange','tk_yongan','tk_nanzhong'] },
      { id: 'tk_yongan', name: 'Vĩnh An', continent: 'shu', biome: 'forest', pos: [-26,1.6,10], neighbors: ['tk_chengdu','tk_nanzhong','tk_jiangling'] },
      { id: 'tk_nanzhong', name: 'Nam Trung', continent: 'shu', biome: 'forest', pos: [-35,1.6,20], neighbors: ['tk_chengdu','tk_yongan'] },
      // Kinh Châu (5)
      { id: 'tk_xiangyang', name: 'Tương Dương', continent: 'jing', biome: 'wind', pos: [-10,1.3,16], neighbors: ['tk_tongguan','tk_fancheng','tk_jiangling'] },
      { id: 'tk_fancheng', name: 'Phàn Thành', continent: 'jing', biome: 'wind', pos: [1,1.3,15], neighbors: ['tk_xuchang','tk_xiangyang','tk_chibi'] },
      { id: 'tk_jiangling', name: 'Giang Lăng', continent: 'jing', biome: 'forest', pos: [-11,1.3,25], neighbors: ['tk_yongan','tk_xiangyang','tk_changsha','tk_chibi'] },
      { id: 'tk_chibi', name: 'Xích Bích', continent: 'jing', biome: 'volcano', pos: [5,1.3,23], neighbors: ['tk_fancheng','tk_jiangling','tk_changsha','tk_chaisang'] },
      { id: 'tk_changsha', name: 'Trường Sa', continent: 'jing', biome: 'forest', pos: [-3,1.3,30], neighbors: ['tk_jiangling','tk_chibi'] },
      // Đông Ngô (6)
      { id: 'tk_hefei', name: 'Hợp Phì', continent: 'wu', biome: 'wind', pos: [23,1.1,13], neighbors: ['tk_xuchang','tk_xuzhou','tk_jianye','tk_chaisang'] },
      { id: 'tk_jianye', name: 'Kiến Nghiệp', continent: 'wu', biome: 'coral', pos: [35,1.1,14], neighbors: ['tk_hefei','tk_wu','tk_chaisang'] },
      { id: 'tk_chaisang', name: 'Sài Tang', continent: 'wu', biome: 'coral', pos: [22,1.1,23], neighbors: ['tk_chibi','tk_hefei','tk_jianye','tk_kuaiji','tk_jiaozhou'] },
      { id: 'tk_wu', name: 'Ngô Quận', continent: 'wu', biome: 'coral', pos: [39,1.1,22], neighbors: ['tk_jianye','tk_kuaiji'] },
      { id: 'tk_kuaiji', name: 'Cối Kê', continent: 'wu', biome: 'coral', pos: [34,1.1,30], neighbors: ['tk_chaisang','tk_wu','tk_jiaozhou'] },
      { id: 'tk_jiaozhou', name: 'Giao Châu', continent: 'wu', biome: 'forest', pos: [24,1.1,32], neighbors: ['tk_chaisang','tk_kuaiji'] },
    ],
    gateBridges: [
      ['tk_bingzhou','tk_changan'], ['tk_ye','tk_hulao'], ['tk_puyang','tk_xuzhou'],
      ['tk_changan','tk_hanzhong'], ['tk_yongan','tk_jiangling'],
      ['tk_tongguan','tk_xiangyang'], ['tk_xuchang','tk_fancheng'],
      ['tk_xuchang','tk_hefei'], ['tk_xuzhou','tk_hefei'], ['tk_chibi','tk_chaisang'],
    ],
  },
};

// Đảm bảo mọi cạnh nối đối xứng hai chiều trên cả 3 bản đồ
Object.values(MAPS).forEach((m) => {
  const byId = new Map(m.territories.map((t) => [t.id, t]));
  for (const t of m.territories) {
    for (const nId of t.neighbors) {
      const n = byId.get(nId);
      if (n && !n.neighbors.includes(t.id)) n.neighbors.push(t.id);
    }
  }
});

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

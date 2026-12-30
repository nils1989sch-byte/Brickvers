# Everything in game/world/room-data.js: our name -> Poly Haven model.
#  tris   triangle budget          px    size of its picture in the atlas
#  kit    0 homes, 1 shops         part  only the meshes whose name contains this
#  size   height in metres (or None: as authored)
def I(src,tris,px,kit=0,part=None,size=None):return dict(src=src,tris=tris,px=px,kit=kit,part=part,size=size)
ITEMS={
 # Homes
 'nightstand':I('ClassicNightstand_01',700,192),'commode':I('GothicCommode_01',900,320),'drawers':I('vintage_wooden_drawer_01',1700,320),
 'cabinet':I('painted_wooden_cabinet',800,320),'lowboard':I('modern_wooden_cabinet',2200,320),'bookcase':I('wooden_bookshelf_worn',1100,256),
 'tv1':I('Television_01',900,256),'tv2':I('television_02',900,256),'stove':I('electric_stove',1600,320),'microwave':I('vintage_microwave',700,192),
 'kettle':I('vintage_electric_kettle',600,128),'pot':I('pot_enamel_01',500,128),'pan':I('brass_pan_01',400,96),'brasspot':I('brass_pot_01',500,96),
 'board':I('wooden_cutting_board',120,96),'wine':I('wine_bottles_01',1200,160),'tea':I('tea_set_01',1600,192),'food':I('long_life_food',700,192),
 'roundtable':I('round_wooden_table_01',900,256),'dining':I('dining_table',700,320),'coffee1':I('modern_coffee_table_01',500,224),'coffee2':I('industrial_coffee_table',900,224),
 'coffee3':I('CoffeeTable_01',1200,256),'side':I('side_table_01',500,160),'barstool':I('bar_chair_round_01',800,160),'pillows':I('throw_pillows_01',700,192),
 'alarm':I('alarm_clock_01',600,96),'clock':I('wall_clock',400,128),'grandfather':I('vintage_grandfather_clock_01',1200,256),
 'frame1':I('hanging_picture_frame_02',160,192),'frame3':I('hanging_picture_frame_03',400,128),'photo':I('standing_picture_frame_01',200,96),
 'mirror':I('ornate_mirror_01',500,160),'suitcase':I('vintage_suitcase',1400,288),'basket':I('wicker_basket_01',700,128),'hamper':I('wicker_basket_02',800,144),
 'carton':I('cardboard_box_01',700,224),'trashbag':I('trashbag',700,192),'boots':I('rubber_boots',900,128),'boombox':I('boombox',800,192),'laptop':I('classic_laptop',1000,160),
 'ukulele':I('Ukulele_01',700,128),'plunger':I('plunger',200,64),'toolbox':I('metal_toolbox',800,160),'bleach':I('bleach_bottle',300,96),'cleaner':I('all_purpose_cleaner',300,96),
 'oakchair':I('modern_arm_chair_01',1300,256),'vase':I('ceramic_vase_01',240,64),'mantel':I('mantel_clock_01',700,96),'gothicbed':I('GothicBed_01',3800,512),
 # Shops
 'rack3':I('steel_frame_shelves_03',1100,320,1),'rackold':I('worn_metal_rack',900,224,1),'cubes':I('wooden_display_shelves_01',900,224,1),
 'register':I('CashRegister_01',1500,256,1),'cart2':I('CoffeeCart_01',3800,384,1),'wetfloor':I('WetFloorSign_01',180,128,1),'cans2':I('metal_trash_can',1300,256,1),
 'seating':I('modular_street_seating',2200,256,1),'bench':I('painted_wooden_bench',500,192,1),'planter':I('planter_box_02',1100,256,1),
 'console':I('gaming_console',300,128,1),'football':I('football',400,96,1),'amfootball':I('american_football',240,96,1),'baseball':I('baseball_01',120,48,1),'bat':I('baseball_bat',160,64,1),
 'dartboard':I('dartboard',240,128,1),'hunting':I('bolt_action_rifle_7_62',900,192,1),'pistol':I('service_pistol',900,128,1),
 'lifejacket':I('life_jacket',900,160,1),'duck':I('rubber_duck_toy',300,80),'gnome':I('garden_gnome',900,128,1),'chess':I('chess_set',2400,160,1),'elephant':I('carved_wooden_elephant',400,80,1),
 'crate1':I('plastic_crate_02',900,128,1),'crate2':I('plastic_crate_03',1200,128,1),'tub':I('plastic_container',500,128,1),'medbox':I('medical_box',400,128,1),
 'extinguisher':I('korean_fire_extinguisher_01',700,128,1),'payphone':I('korean_public_payphone_01',1400,192,1),'wheelchair':I('wheelchair_01',4200,224,1),'crutches':I('vintage_crutches_01',500,96,1),
 'handtruck':I('hand_truck',1200,128,1),'generator':I('portable_generator',2200,256,1),'jerrycan':I('metal_jerrycan_green',600,128,1),'radio':I('vintage_radio_transceiver',2600,256,1),
 'armycrate':I('wooden_military_crate',1200,256,1),'woodcrate':I('wooden_crate_01',500,160,1),'campstool':I('folding_wooden_stool',400,96,1),'chalkboard':I('standing_chalkboard_01',300,192,1),
 'hat':I('fishermans_hat',400,96,1),'cassette':I('cassette_player',240,64,1),'buns':I('hamburger_buns',360,96,1),'cake':I('carrot_cake',400,96,1),'croissant':I('croissant',200,64,1),
 'ammo':I('ammo_box',400,96,1),'ladder':I('ladder_sectioned_01',900,128,1),'trolley':I('industrial_storage_cart',1200,192,1),'camera':I('security_camera_01',500,96,1),
 'stool':I('metal_stool_01',700,128,1),'jug':I('multi_cleaner_5_litre',300,96,1),
 'cookware':I('brass_pot_02',400,96,1),'boxed':I('russian_food_cans_01',300,128,1),
}

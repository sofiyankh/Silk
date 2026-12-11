"use client";

import React, { createContext, useContext, useEffect, useState } from "react";

export type Lang = "tn" | "en";

const STORAGE_KEY = "silk_lang_v1";

/**
 * Tunisian Darja (tn) dictionary keyed by the English source string.
 * Lookup is O(1); unmapped strings safely fall back to English.
 */
const TN_MAP: Record<string, string> = {
  // ---------- Navbar & Global ----------
  Shop: "المنتجات",
  "Shop All": "كل المنتجات",
  Collections: "المجموعات",
  "Studio 3D": "مودالك 3D",
  Studio: "الستوديو",
  "Studio Design": "ستوديو التصميم",
  About: "احنا شكون",
  Contact: "كلمنا",
  Home: "الرئيسية",
  Search: "لوّج",
  Cart: "القفة",
  Account: "حسابي",
  "Your Cart": "قفتك",
  "Toggle navigation menu": "بدّل قائمة التصفح",
  "Shopping Cart": "قفة الشراء",
  "Search Products": "لوّج على منتجات",
  "Search hoodies, sakura, butterfly...": "لوّج على Hoodies، ساكورا، فراشات...",
  Popular: "الأكثر طلباً",
  Butterfly: "فراشة",
  Sakura: "ساكورا",
  Signature: "سيغناتشر",
  "Switch language": "بدّل اللغة",
  Checkout: "كمّل الطلب",
  "Proceed to Checkout": "كمّل الطلب",
  "20% OFF": "خصم 20%",
  NEW: "جديد",
  Wishlist: "المفضلة",
  "View": "شوف",
  "Place Order": "أبعث الطلب",
  "Continue Shopping": "كمّل تفرّج",
  Loading: "قاعد يحضّر...",
  "Loading...": "قاعد يحضّر...",

  // ---------- Announcement ----------
  "CASH ON DELIVERY AVAILABLE • NOUVELLE COLLECTION DISPONIBLE":
    "الخلاص كي يوصلك متوفر • المجموعة الجديدة وصلت",

  // ---------- Footer ----------
  "Artistic streetwear brand blending heavyweight minimalist silhouettes with intricate botanical illustrations and delicate Japanese cherry blossom artistry.":
    "ماركة ستريت وير فنية تخلط القصّات الواسعة الثقيلة مع رسومات نباتية متقنة وفن الساكورا الياباني.",
  "Monastir, Tunisia": "المنستير، تونس",
  "Tel / WhatsApp:": "تاليفون / واتساب:",
  Shopping: "التسوق",
  "All Products": "كل المنتجات",
  Hoodies: "Hoodies",
  "T-Shirts": "تي شيرتات",
  Pants: "سروال",
  Accessories: "إكسسوارات",
  "New Arrivals": "وصلو جدد",
  "Customer Service": "خدمة الحرفاء",
  "Contact Us": "كلمنا",
  "Cash on Delivery (COD)": "الخلاص كي يوصلك (COD)",
  "Payment at doorstep in TND": "الخلاص على الباب بالدينار التونسي",
  "Brand Philosophy": "فلسفة الماركة",
  "Orders & Support": "الطلبات والدعم",
  "Contact Support": "تواصل مع الدعم",
  "Command Assistance": "مساعدة في الطلب",
  "Direct Guest Checkout (No Account Needed)": "طلب مباشر بلا حساب",
  "All rights reserved.": "كل الحقوق محفوظة.",
  "Made with precision": "معمول بالدقة",
  "CSV Direct Order": "طلب مباشر",

  // ---------- Cart drawer ----------
  "Your Bag": "قفتك",
  "Your shopping bag is empty.": "قفتك فارغة.",
  "10% discount applied!": "تخفيض 10% تطبّق!",
  "15% welcome discount applied!": "تخفيض الترحيب 15% تطبّق!",
  "Invalid discount code": "كود التخفيض غلط",
  "Discover Collections": "شوف المجموعات",
  Size: "القياس",
  Color: "اللون",
  Subtotal: "المجموع الفرعي",
  "Taxes included. Cash on Delivery (COD) calculated at checkout.":
    "الأسعار تشمل الأداءات. الخلاص عند التسليم يتحدد وقت الطلب.",
  "View Full Cart": "شوف القفة كاملة",

  // ---------- Hero ----------
  "Spring / Summer 2026": "ربيع / صيف 2026",
  "Botanical Series": "سلسلة النباتات",
  "More Than Just": "أكثر من مجرد",
  Clothes: "دبش",
  "Streetwear for a different generation. Oversized 450GSM cotton silhouettes layered with hand-illustrated cherry blossoms and delicate butterfly artwork.":
    "ستريت وير لجيل جديد. قصّات واسعة من قطن 450 غرام، مزينة بزهور الساكورا والفراشات بطباعة عالية الجودة.",
  "Shop Now": "إشري توّا",
  "Ambient Video": "فيديو",
  "Switch to Photo": "بدّل للتصويرة",
  "Play Video": "شغّل الفيديو",

  // ---------- Home ----------
  "Signature Collection": "مجموعة SILK الأصلية",
  "Signature Silk Collection": "مجموعة SILK الأصلية",
  "The handwritten needle & thread logo paired with delicate songbirds.":
    "شعار الإبرة والخيط المكتوب باليد مع عصافير رقيقة.",
  "Delicate cherry blossom branches trailing along the shoulders, sleeves and back.":
    "أغصان ساكورا رقيقة على الكتافين واليدين والتّالي.",
  "Vibrant botanical petals stitched onto heavyweight midnight black cotton.":
    "أوراق نباتية زاهية مخيّطة على قطن أكحل ثقيل.",
  "Detailed monochrome butterfly motifs on buttery cream fleece.":
    "فراشات مفصّلة بأبيض وأكحل على فليس كريمي.",
  Original: "أصلي",
  "Sakura Collection": "مجموعة ساكورا",
  "Floral Collection": "مجموعة النباتات",
  "Butterfly Collection": "مجموعة الفراشات",
  "Silk Needle & Thread": "إبرة وخيط SILK",
  "Spring Series": "سلسلة الربيع",
  "Midnight Botanical": "نباتات الليل",
  "Exclusive Edition": "إصدار حصري",
  "Featured Collection": "مجموعة مختارة",
  "Carefully curated seasonal capsules": "مجموعات موسمية مختارة بعناية",
  "View all": "شوف الكل",
  "Featured Pieces": "قطع مختارة",
  "Heavyweight 450GSM cotton silhouettes": "قصّات من قطن 450 غرام",
  "Shop Catalog": "شوف المنتجات",
  "Brand Manifesto": "مانيفستو الماركة",
  "Art In Every Detail.": "الفن في كل تفصيلة.",
  "Oversized Silhouettes.": "قصّات واسعة.",
  "Silk was founded at the crossroads of contemporary urban streetwear culture and traditional oriental botanical fine art. Each garment is constructed from 450GSM brushed organic cotton, offering substantial drape and luxurious comfort, finished with high-definition DTF graphic prints that tell a story.":
    "SILK تولدت من لقاء ثقافة الستريت وير العصرية مع الفن النباتي الشرقي. كل قطعة معمولة من قطن عضوي 450 غرام، مريحة وثقيلة، ومزينة بطباعة DTF عالية الجودة تحكي حكاية.",
  "GSM Cotton": "غرام قطن",
  "Organic Fleece": "فليس عضوي",
  "Cash Delivery": "الخلاص عند التسليم",
  "Inspect your garment upon arrival and pay in cash directly to our courier anywhere in Tunisia.":
    "شوف القطعة كي توصلك وخلص كاش للموصّل في أي بلاصة في تونس.",
  "450GSM Luxury Terry": "تيري فاخر 450 غرام",
  "Heavyweight custom milled organic cotton crafted for exceptional drape and enduring softness.":
    "قطن عضوي ثقيل معمول خصيصاً، يعطي طيحة باهية ونعومة تدوم.",
  "Hassle-Free Exchanges": "تبديل بلا وجيعة راس",
  "Easy size exchange within 7 days to make sure your oversized silhouette fits you perfectly.":
    "بدّل القياس في 7 أيام باش القطعة تجيك قدّك.",
  "The Silk Archive": "أرشيف SILK",
  "Join Our Community For Exclusive Drops": "إنضم للمجموعة وخذ إصدارات حصرية",
  "Receive private access to limited capsule releases, seasonal archives, and secret discount codes.":
    "إستقبل دعوات خاصة للإصدارات المحدودة، أرشيف المواسم، وأكواد خصم سرية.",
  "Enter your email address": "أكتب الإيميل متاعك",
  Subscribe: "إشترك",
  "Silk Archive Collection": "مجموعة أرشيف SILK",
  "You May Also Like": "يعجبك زادة",

  // ---------- Shop ----------
  "Autumn / Winter Archive": "أرشيف الخريف / الشتاء",
  HOODIES: "Hoodies",
  "Comfort meets style. Heavyweight streetwear engineered for every day.":
    "الراحة تلتقي بالستايل. ستريت وير ثقيل معقول لكل نهار.",
  Showing: "نوريّو",
  pieces: "قطعة",
  "No products found matching your active filters.": "ما لقيناش منتجات تطابق الفلاتر.",
  "Reset All Filters": "رجّع كل الفلاتر",
  "Filters & Sort": "فلاتر وترتيب",
  "Filters & Sort (Active)": "فلاتر وترتيب (مفعّل)",
  Hide: "خبّي",
  Show: "ورّي",
  Categories: "الأصناف",
  "Filter by Size": "فلتر بالقياس",
  "Filter by Color": "فلتر باللون",
  "Sort By": "رتّب حسب",
  "Newest Arrivals": "الجديد أول",
  "Price: Low to High": "السعر: من الأقل للأكثر",
  "Price: High to Low": "السعر: من الأكثر للأقل",
  "Clear All Filters": "نظّف كل الفلاتر",
  White: "أبيض",
  Cream: "كريمي",
  Grey: "رمادي",
  Black: "أكحل",
  Pink: "وردي",

  // ---------- Product detail ----------
  Front: "القدّام",
  Back: "التّالي",
  "Sleeves & Shoulders": "اليدين والكتافين",
  "360° View": "شوف 360°",
  "Exit 360°": "أخرج من 360°",
  "In Stock (COD Available)": "متوفر (الخلاص عند التسليم)",
  "Select Size": "إختار القياس",
  "Size Guide": "دليل القياسات",
  "Add to Cart": "زيد للقفة",
  "Added to your bag! Check your drawer or proceed to checkout.":
    "تزادت في قفتك! شوف القفة ولا كمّل الطلب.",
  "Paiement à la livraison (COD) partout en Tunisie": "الخلاص عند التسليم في كل تونس",
  "Échange gratuit de taille sous 7 jours": "تبديل القياس مجاني في 7 أيام",
  "Coton lourd 450GSM haute durabilité": "قطن ثقيل 450 غرام يدوم برشا",
  "Product Details": "تفاصيل المنتج",
  "Size & Fit": "القياس والقصة",
  "Shipping & Returns": "التوصيل والإرجاع",
  "• 450GSM custom heavy terry organic fleece.": "• فليس تيري عضوي ثقيل 450 غرام.",
  "• High-definition front, sleeve and back botanical DTF graphic print.":
    "• طباعة نباتية عالية الجودة في القدّام، اليدين والتّالي.",
  "• Double-layered hood with metallic aglets on heavy drawcords.":
    "• كابّ بطبقتين مع رؤوس معدنية في الخيوط.",
  "• Kangaroo pocket with reinforced bar-tack stitching.":
    "• جيب كانغورو بخياطة مقوّاة.",
  "• Designed in Tunis, crafted with meticulous quality control.":
    "• مصمم في تونس، معمول بمراقبة جودة دقيقة.",
  "• Signature relaxed streetwear oversized fit.": "• قصة ستريت وير واسعة ومريحة.",
  "• Dropped shoulders and slightly cropped body length.":
    "• كتافين طايحين وطول الجسم شوية قصير.",
  "• Male model is 184cm (6 ft) wearing size L.":
    "• العارض طولو 184 صم ويلبس قياس L.",
  "• Female model is 170cm (5 ft 7 in) wearing size M.":
    "• العارضة طولها 170 صم وتلبس قياس M.",
  "• Take your regular size for an oversized look, or size down for standard fit.":
    "• خذ قياسك العادي للوك الواسع، ولا قياس أصغر للقصة العادية.",
  "• Delivery across Tunisia takes 24 to 48 business hours.":
    "• التوصيل في تونس ياخذ 24 لـ 48 ساعة خدمة.",
  "• Flat rate 7.000 TND delivery across Tunisia.": "• التوصيل 7.000 دينار في كل تونس.",
  "• You may open the parcel in front of the courier before acceptance.":
    "• تنجم تحل الكوليّ قبل ما تقبلها قدّام الموصّل.",
  "Paiement à la livraison :": "الخلاص عند التسليم:",
  "payez en espèces à la réception de votre colis.": "خلص كاش كي توصلك الكوليّة.",

  // ---------- Collections ----------
  "Signature Silk Needle & Thread": "إبرة وخيط SILK الأصلية",
  "The official cursive Silk insignia paired with singing blossom birds":
    "شعار SILK الرسمي مع عصافير مغنية على الأزهار",
  "Sakura Blossom Collection": "مجموعة زهور الساكورا",
  "Spring cherry blossom branches trailing along the shoulders and hood":
    "أغصان الساكورا الربيعية على الكتافين والكابّ",
  "Midnight Floral Collection": "مجموعة النباتات الليلية",
  "Azure and cobalt petal DTF graphic print contrasting deep black cotton":
    "طباعة أزرق سماوي وكوبالت على قطن أسود غامق",
  "Delicate metamorphosis across heavyweight 450GSM cream fleece":
    "تحوّل رقيق على فليس كريمي ثقيل 450 غرام",
  "Interactive Capsule Showroom • 2026 Archive": "معرض المجموعات التفاعلي • أرشيف 2026",
  "The Silk Collection Rail": "رفّ مجموعات SILK",
  "Interact directly with each capsule silhouette. Sway the hangers, rotate to inspect rear DTF graphics, or tap any hoodie for 3D inspection.":
    "تفاعل مباشرة مع كل قطعة. حرّك العلاقات، دوّر باش تشوف الطباعة من ورا، ولا اضغط على أي كابيشون باش تشوفو 3D.",
  "Explore Capsules Below": "شوف المجموعات للتحت",
  "Curated Capsules": "مجموعات مختارة",
  "Seasonal Archive Series": "سلسلة أرشيف المواسم",
  "Each capsule explores an exclusive dialogue between high-definition botanical DTF print and heavyweight 450GSM relaxed street cuts.":
    "كل مجموعة فيها حوار بين الطباعة النباتية المتقنة والقصّات الواسعة من قطن 450 غرام.",
  "Capsule Series": "سلسلة المجموعة",
  "Explore Capsule": "شوف المجموعة",
  "Capsule Archive": "أرشيف المجموعة",
  garments: "قطعة",
  "garments in capsule": "قطعة في المجموعة",

  // ---------- Cart page ----------
  "Your Cart is Empty": "قفتك فارغة",
  "You have no items in your shopping bag. Explore our collection of premium botanical streetwear.":
    "ما فماش حاجة في القفة. تفرّج على مجموعات الستريت وير النباتية.",
  "Discover Collection": "شوف المجموعة",
  "Clear Bag": "نظّف القفة",
  "Order Summary": "ملخص الطلب",
  Discount: "خصم",
  "Shipping (Tunisia)": "التوصيل (تونس)",
  FREE: "مجاني",
  Total: "المجموع",
  "Have a promotional code?": "عندك كود تخفيض؟",
  Apply: "طبّق",
  "Coupon": "كود",
  applied: "تطبّق",

  // ---------- Checkout ----------
  "No items to checkout": "ما فماش حاجة باش تخلصها",
  "Please add items to your cart before proceeding to checkout.":
    "زيد منتجات للقفة قبل ما تكمّل الطلب.",
  "Explore Shop": "تفرّج على المنتجات",
  "Complete your order with secure delivery": "كمّل طلبك بتوصيل آمن",
  "Shipping Information": "معلومات التوصيل",
  "Full Name *": "الإسم الكامل *",
  "Email Address *": "الإيميل *",
  "Phone Number (Tunisia) *": "رقم التليفون (تونس) *",
  "Street Address *": "العنوان *",
  "City / Delegation *": "المدينة / المعتمدية *",
  "Governorate (Gouvernorat) *": "الولاية *",
  "Postal Code": "الرمز البريدي",
  "Direct guest checkout — our team will call your phone number to confirm before dispatch.":
    "طلب بلا حساب — فريقنا يتصل بيك قبل ما نبعثو.",
  Remove: "نحّي",
  "Payment Method": "طريقة الخلاص",
  "Cash on Delivery • Paiement à la livraison (COD)": "الخلاص عند التسليم (COD)",
  "Available Nationwide": "متوفر في كل تونس",
  "Pay in cash directly to the courier when your package arrives at your doorstep anywhere in Tunisia (Monastir, Tunis, Sousse, Sfax, etc.). No online payment or credit card required.":
    "خلص كاش للموصّل كي توصل الكوليّة لباب دارك في أي بلاصة في تونس (المنستير، تونس، سوسة، صفاقس...). ما تحتاجش خلاص أونلاين ولا كارطة بنكية.",
  "Processing Order...": "قاعدين نبعثو الطلب...",
  "By placing your order, you agree to Silk terms of service & COD policy.":
    "كي تبعث الطلب، توافق على شروط الخدمة وسياسة الخلاص عند التسليم متاع SILK.",
  "Delivery (Tunisia)": "التوصيل (تونس)",
  "Total Amount Due": "المبلغ الكلي",
  "Express Courier Delivery": "توصيل سريع",
  "Delivery in 24–48 hours. Our delivery agent will contact your phone before arriving.":
    "التوصيل في 24–48 ساعة. الموصّل يتصل بيك قبل ما يوصل.",
  "Your cart is empty": "قفتك فارغة",
  "Please fill in all mandatory shipping fields": "عمّر كل المعلومات اللي لازمين للتوصيل",
  "Our checkout is experiencing high traffic right now. Your cart is safe — please try again in a moment.":
    "برشا طلبات توّا. قفتك محفوظة — عاود جرّب بعد شوية.",
  "Failed to process order. Your cart has been preserved.": "ما نجّمناش نبعثو الطلب. قفتك محفوظة.",
  "An unexpected error occurred. Your cart has been preserved — please try again.":
    "صار خطأ غير متوقع. قفتك محفوظة — عاود جرّب.",
  "Tel:": "تاليفون:",
  "Full Name": "الإسم الكامل",
  "Phone Number": "رقم التليفون",
  "Delivery Address": "عنوان التوصيل",
  "Cash on Delivery": "الخلاص عند التسليم",

  // ---------- Order confirmation ----------
  "Order Received": "وصلنا طلبك",
  "Thank You For Your Order": "يعطيك الصحة على طلبك",
  "Order reference:": "مرجع الطلب:",
  "Your order has been logged with our atelier. We are finalizing your receipt — this page will refresh automatically, or our team will contact you shortly.":
    "طلبك تسجّل عندنا. قاعدين نكملو الوصل — الصفحة تتحدّث وحدها، ولا فريقنا يتصل بيك قريب.",
  "Order Confirmed": "طلبك تسجّل",
  "We have received your order. Our team will verify your phone number and dispatch your hoodie via express delivery within 24–48 hours.":
    "وصلنا طلبك. فريقنا يتأكد من رقمك ويبعث الكابيشون بالتوصيل السريع في 24–48 ساعة.",
  "Cash on Delivery Instructions": "تعليمات الخلاص عند التسليم",
  "Please prepare the exact amount of": "حضّر بالضبط",
  "in cash.": "كاش.",
  "The delivery courier will contact you at": "الموصّل يتصل بيك على",
  "before arriving at your address.": "قبل ما يوصل لعنوانك.",
  "Order Information": "معلومات الطلب",
  "Payment Details": "تفاصيل الخلاص",
  "Cash On Delivery (Espèces)": "الخلاص عند التسليم (كاش)",
  Status: "الحالة",
  "Placed on:": "تاريخ الطلب:",
  "Purchased Items": "المنتجات المشتراة",
  "Total Amount": "المجموع الكلي",
  Shipping: "التوصيل",
  "View My Account": "شوف حسابي",

  // ---------- About ----------
  "The Silk Story": "حكاية SILK",
  "More than just clothes. An artistic streetwear dialogue between Mediterranean craftsmanship and Japanese botanical discipline.":
    "أكثر من مجرد دبش. حوار فني بين الصنعة المتوسطية والفن النباتي الياباني.",
  "Substantial Silhouettes": "قصّات ثقيلة",
  "We reject lightweight, fast-fashion disposability. Every Silk hoodie starts with custom-developed 450GSM organic brushed cotton fleece, providing an architectural drop and a heavy, protective drape that retains its structure over years of wear.":
    "ما نحبّوش الدبش الخفيفة اللي تتكسر بسرعة. كل كابيشون SILK معمول من فليس قطن عضوي 450 غرام، يعطي طيحة قوية وقصّة تحافظ على شكلها لسنين.",
  "The relaxed, drop-shoulder silhouette ensures unrestricted movement and an effortless, contemporary street presence.":
    "القصّة الواسعة والكتافين الطايحين يعطيو حرية في الحركة وحضور عصري ساهل.",
  "Botanical Fine Art": "فن نباتي",
  "Our artwork explores nature's fragility. Rather than loud graphic logos, Silk incorporates trailing sakura blossoms, songbirds on flowering branches, and intricate monarch butterflies.":
    "رسوماتنا تحكي على رقّة الطبيعة. بدل شعارات كبيرة، SILK فيها أغصان ساكورا، عصافير على الأزهار، وفراشات ملكية متقنة.",
  "Each illustration is applied using high-density DTF graphic printing, celebrating crisp botanical detail on heavyweight fleece.":
    "كل رسمة تتطبق بطبعة عالية الكثافة بتفاصيل واضحة وجودة عالية.",
  "Direct To Your Door Across Tunisia": "مباشرة لباب دارك في كل تونس",
  "We offer direct express Cash on Delivery (COD) service nationwide. Inspect your garment, feel the 450GSM weight in your hands, and pay in cash upon arrival.":
    "نوفرو خدمة توصيل سريع والخلاص عند التسليم في كل الولايات. شوف القطعة، حسّ بثقل 450 غرام، وخلص كاش كي توصلك.",
  "Explore Current Pieces": "شوف القطع الحالية",

  // ---------- Contact ----------
  "Customer Care": "رعاية الحرفاء",
  "Get In Touch": "كلمنا",
  "Questions regarding size choices, shipping status, or wholesale inquiries? Our concierge team is here to assist you.":
    "عندك سؤال على القياس، حالة التوصيل، ولا طلب بالجملة؟ فريقنا موجود يعاونك.",
  "Direct Inquiries": "تواصل مباشر",
  "Phone / WhatsApp Concierge": "تاليفون / واتساب",
  "Mon - Sat: 9:00 AM - 7:00 PM": "الإثنين - السبت: 9:00 صباحاً - 7:00 ليلاً",
  "Email Support": "دعم بالإيميل",
  "Response within 24 hours": "نجاوبوك في 24 ساعة",
  "Studio & Atelier": "الستوديو والورشة",
  "Cash on Delivery guarantee:": "ضمان الخلاص عند التسليم:",
  "Every order is accompanied by tracking and a phone confirmation call before delivery.":
    "كل طلب فيه تتبع ومكالمة تأكيد قبل التوصيل.",
  "Message Transmitted": "الرسالة وصلت",
  "Thank you for reaching out. A Silk representative will review your inquiry and contact you shortly.":
    "يعطيك الصحة على تواصلك. ممثل SILK يشوف رسالتك ويتصل بيك قريب.",
  "Send a Message": "أبعث رسالة",
  "Your Name *": "إسمك *",
  "Order Number (Optional)": "رقم الطلب (إختياري)",
  "Message *": "الرسالة *",
  "How can we assist you today?": "كيفاش نعاونوك اليوم؟",
  "Send Message": "أبعث الرسالة",

  // ---------- Guest checkout pages ----------
  "Frictionless Guest Checkout": "طلب ساهل بلا حساب",
  "Guest Orders Only": "طلبات بلا حساب",
  "Silk does not require customer accounts or passwords. Simply add items to your cart and proceed directly to checkout. Your orders are confirmed via SMS/WhatsApp.":
    "SILK ما تحتاجش حساب ولا كلمة سر. زيد الدبش للقفة وكمّل الطلب مباشرة. نأكدو الطلب بالإس إم إس ولا واتساب.",
  "Go to Shop / Catalog": "روح للمنتجات",
  "Need help with a previous order? Contact us on": "تحتاج مساعدة في طلب قديم؟ كلمنا على",
  "Customer Support": "دعم الحرفاء",
  "Direct Guest Checkout Active": "الطلب مباشر بلا حساب",
  "No Account Needed": "ما تحتاجش حساب",
  "At Silk, customer orders are processed with frictionless direct checkout. Your delivery and contact information are registered automatically with your order.":
    "في SILK، الطلبات تتم مباشرة بلا حساب. معلومات التوصيل والتواصل تتسجل مع طلبك وحدها.",
  "How Silk Orders Work:": "كيفاش يعمل الطلب في SILK:",
  "Select your streetwear pieces and size directly.": "إختار القطع والقياس مباشرة.",
  "Enter your phone & delivery address at checkout.": "أكتب رقم تاليفونك وعنوان التوصيل وقت الطلب.",
  "Cash on Delivery (COD) across all Tunisian governorates.":
    "الخلاص عند التسليم (COD) في كل ولايات تونس.",
  "Explore Collections & Shop": "تفرّج على المجموعات والمنتجات",

  // ---------- 404 ----------
  "Error 404": "خطأ 404",
  "Piece Not Found": "القطعة ما لقيانهاش",
  "The garment, collection, or destination you are searching for does not exist in the Silk archive or has been retired.":
    "القطعة ولا المجموعة ولا الصفحة اللي تلوّج عليها ما موجوداش في أرشيف SILK ولا تسكّرت.",
  "Shop The Archive": "تفرّج على الأرشيف",
  "Return Home": "رجّع للرئيسية",

  // ---------- Rail showcase ----------
  "Physical Garment Rail • Interactive Capsule": "رفّ الدبش • كبسولة تفاعلية",
  "The Silk Physical Rail": "رفّ الدبش متاع SILK",
  "Drag to sway the garments, swipe to rotate angles, or tap any piece to open full 3D inspection.":
    "اسحب باش تحرّك الدبش، اسوايب باش تدوّر الزاوية، ولا اضغط على قطعة باش تشوفها 3D.",
  "Explore Entire Catalog": "شوف كل المنتجات",
  "450 GSM Organic Cotton": "قطن عضوي 450 غرام",
  "Heavyweight Fleece": "فليس ثقيل",
  "Botanical Butterfly": "فراشة نباتية",
  "Oversized Fit": "قصة واسعة",
  "450 GSM Heavy Fleece": "فليس ثقيل 450 غرام",
  "Azure Sakura Graphic": "رسمة ساكورا زرقاء",
  "Double-Lined Hood": "كابّ بطبقتين",
  "Preshrunk French Terry": "تيري فرنسي مصغّر",
  "450 GSM Heavyweight Cotton": "قطن ثقيل 450 غرام",
  "Crimson Maple Branches": "أغصان قيقب حمراء",
  "Brushed Fleece Interior": "فليس مفروّش من الداخل",
  "Relaxed Street Fit": "قصة ستريت مريحة",
  "450 GSM Luxury Fleece": "فليس فاخر 450 غرام",
  "Vibrant Red Foliage": "أوراق حمراء زاهية",
  "Reinforced Ribbed Cuffs": "أساور مقوّاة",
  "Kangaroo Pocket": "جيب كانغورو",
  "450 GSM Heavy Cotton": "قطن ثقيل 450 غرام",
  "Monochrome Ink": "حبر أبيض وأكحل",
  "Ribbed 2x2 Cuffs": "أساور مضلّعة 2x2",
  "450 GSM French Terry": "تيري فرنسي 450 غرام",
  "Contrasting White Blossom": "زهرة بيضاء متباينة",
  "Preshrunk Organic Fleece": "فليس عضوي مصغّر",
  "Exclusive Silk Edition": "إصدار SILK حصري",

  // ---------- Studio ----------
  "Active Piece": "القطعة",
  "Pattern Review": "موديل 2D",
  "Live 3D Stage": "مودالك 3D",
  "3D Hoodie Model": "مودالك 3D",
  "Stitched 2D Hoodie": "موديل 2D",
  "Front panel": "القدّام",
  "Back panel": "التّالي",
  "Right sleeve": "اليد اليمين",
  "Left sleeve": "اليد اليسار",
  "R. Sleeve": "اليد اليمين",
  "L. Sleeve": "اليد اليسار",
  "2D Stitched": "موديل 2D",
  "3D Hoodie": "مودالك 3D",
  Previous: "إرجع",
  Next: "كمّل",
  Edit: "بدّل",
  "Your Design Layers": "التصاور متاعك",
  "Compare: None": "قارن مع حاجة: لا شيء",
  "Credit card (8.6 × 5.4 cm)": "كارطة بنكية (8.6 × 5.4 صم)",
  "Smartphone (7.1 × 14.7 cm)": "تيليفون (7.1 × 14.7 صم)",
  "A5 page (14.8 × 21 cm)": "ورقة A5 (14.8 × 21 صم)",
  "A4 sheet (21 × 29.7 cm)": "ورقة A4 (21 × 29.7 صم)",
  "A3 sheet (29.7 × 42 cm)": "ورقة A3 (29.7 × 42 صم)",
  "Select an artwork to see cm comparison.": "إختار تصويرة باش تشوف القياس بالصم.",
  "or drop PNG / SVG here": "ولا حط تصويرة لهنا",
  Chest: "الصدر",
  Len: "الطول",
  Sleeve: "اليد",
  cm: "صم",
  Spin: "دوّر وحده",
  "Welcome to SILK Design Studio": "مرحبا بيك في ستوديو SILK",
  "Choose Your Design Mode": "إختار نمط التصميم",
  "Pick one mode — the studio will only show the tools for it.": "إختار نمط واحد، والستوديو يوريك كان الأدوات متاعو.",
  "Put your photos together on one hoodie.": "جمّع تصاورك في كابيشون واحد.",
  "Pick a collage template": "إختار قالب كولاج",
  "Upload the photos it asks for": "حط التصاور اللي يطلبها",
  "Front & back only — no extra steps": "القدّام والتّالي برك — بلا خطوات زايدة",
  "Design a Couples Piece": "صمّم قطعة كوبل",
  "Build your own print, text and layout.": "إبني الطبعة والكتابة والترتيب متاعك.",
  "Upload PNG/SVG or add Arabic/Latin text": "حط PNG/SVG ولا زيد كلام عربي/فرونسي",
  "Place artwork in real cm on 4 panels": "حط التصويرة بالصم على 4 قطع",
  "Preview in 2D and 3D before ordering": "شوفها 2D و 3D قبل ما تطلب",
  "Design Custom Artwork": "صمّم تصويرة عادية",
  "You can switch mode later from the left panel.": "تنجّم تبدّل النمط من بعد من اللوحة اليسار.",
  "Design Mode": "نمط التصميم",
  Change: "بدّل",
  "Build your collage": "إبني الكولاج متاعك",
  "Two quick steps: pick a style, then upload the photos it asks for.":
    "زوز خطوات: إختار الستايل، وبعد حط التصاور اللي يطلبها.",
  "1. Choose a style": "1. إختار الستايل",
  "2. Upload the photos": "2. حط التصاور",
  "Then resize & place it on the hoodie.": "وبعد بدّل حجمها وحطّها على الكابيشون.",
  "Pick the layout that fits your photos.": "إختار التخطيط اللي يجي مع تصاورك.",
  "This style needs": "الستايل هذا يحتاج",
  photos: "تصاور",
  uploaded: "محطوطة",
  Multi: "بزاف",
  "Previous step": "الخطوة اللي قبل",
  "Place collage on hoodie": "حطّ الكولاج على الكابيشون",
  "After placing, drag the handles on the hoodie to resize and position it.":
    "بعد ما تحطّها، جرّب المقابض على الكابيشون باش تبدّل الحجم والمكان.",
  "Upload at least 1 photo for the collage.": "حط تصويرة واحدة على الأقل في الكولاج.",
  "Choose a collage style": "إختار ستايل الكولاج",
  "Place & resize it on the hoodie": "حطّها و بدّل حجمها على الكابيشون",
  "Open Collage Builder": "إفتح بناء الكولاج",
  "After placing, drag the handles on the hoodie to resize and position the collage.":
    "بعد ما تحطّها، جرّب المقابض على الكابيشون باش تبدّل الحجم والمكان.",
  "SILK Atelier": "ورشة SILK",
  "See 2D Hoodie": "موديل 2D",
  "See 3D Hoodie": "مودالك 3D",
  "Custom Artwork": "تصميم عادي",
  "Couples Collage": "كولاج كوبل",
  "Front & Back Only": "القدّام والتّالي برك",
  "Select Collage Template": "إختار قالب الكولاج",
  "Upload 4 Photos": "حط 4 تصاور",
  "Apply Collage": "ركّب الكولاج",
  "Rendering Collage...": "قاعد يركّب في الكولاج...",
  "Search templates...": "لوّج على قالب...",
  "No templates match": "ما فماش قالب بالاسم هذا",
  "Photo": "تصويرة",
  "Add Artwork": "زيد تصويرة",
  "Choose Image": "إختار تصويرة",
  "Drag PNG / JPG / SVG here. Transparent PNG works best.": "حط تصويرة PNG / JPG / SVG لهنا.",
  "Add Text (Arabic / EN)": "أكتب كلام (عربي / فرونسي)",
  Tools: "الأدوات",
  "Move / Resize": "حرّك / كبّر",
  "Pan Stage": "حرّك اللوحة",
  "Reset View": "رجّع اللوحة",
  Layers: "التصاور الموجودين",
  "Delete Selected": "فسّخ التصويرة",
  Undo: "إرجع خطوة",
  Guide: "دليل",
  Save: "سجّل",
  "Unisex Size": "القياس (الطي)",
  "Auto-adjust & upscale on size change": "كبّر التصويرة وحدها كي تبدّل القياس",
  "Garment Color": "لون الكابيشون",
  "Garment pieces": "قطع الكابيشون",
  "Size, Color & Adjust": "القياس واللون والتعديل",
  "Compare with real object": "قارن مع حاجة حقيقية",
  "Upper chest": "الصدر الفوقاني",
  "Left chest": "الصدر اليسار",
  "Right chest": "الصدر اليمين",
  "Center chest": "وسط الصدر",
  "Lower front": "القدّام اللتحت",
  "Full front": "القدّام كامل",
  "Upper back": "التّالي الفوقاني",
  "Center back": "وسط التّالي",
  "Lower back": "التّالي اللتحت",
  "Upper left": "الفوق يسار",
  "Upper right": "الفوق يمين",
  "Full back": "التّالي كامل",
  Cap: "الكابّ",
  "Upper sleeve": "اليد الفوقانية",
  "Mid sleeve": "وسط اليد",
  "Lower sleeve": "اليد اللتحت",
  "Full sleeve": "اليد كاملة",
  "Long strip": "شريط طويل",
  Top: "الفوق",
  Bottom: "اللتحت",
  Left: "يسار",
  Right: "يمين",
  "Full pocket": "الجيب كامل",
  "Optic White": "أبيض ناصع",
  "Silk Cream": "كريمي SILK",
  "Deep Black": "أكحل غامق",
  "Heather Grey": "رمادي",
  "Sand Beige": "بيج رملي",
  "Capsule Piece": "قطعة من المجموعة",
  "SILK ARCHIVE": "أرشيف SILK",
  "Quick Positions": "بلايص حاضرة",
  "Exact Size & Position (cm)": "القياس بالضبط (صم)",
  "Width (cm)": "العرض (صم)",
  "Height (cm)": "الطول (صم)",
  "From top": "من الفوق",
  "From center": "من الوسط",
  "Adjust Selected": "عدّل التصويرة",
  Center: "في الوسط",
  Flip: "إقلب",
  "Crop Selected Artwork": "قصّ التصويرة",
  "Keep proportions": "حافظ على القياس",
  "2D Model Style": "شكل الكابيشون 2D",
  "Open Sleeves": "يدين محلولين",
  "Closed Sleeves": "يدين مسكّرين",
  "Straight Open Sleeves": "يدين محلولين",
  "Front View": "القدّام",
  "Back View": "التّالي",
  "Show center fold guides": "ورّي خطوط الطي",
  "Show cm measurements": "ورّي القياسات بالصم",
  "Download 2D PNG": "تيليشارجي تصويرة 2D",
  "Export Project (.json)": "تيليشارجي المشروع (.json)",
  "Open 3D Hoodie Model": "شوف المودالك 3D",
  "Finish & Order (89 TND)": "كمّل و اطلب (89 دينار)",
  "Saving Design...": "قاعد يسجّل...",
  "Tools & Art": "الأدوات والتصاور",
  "Size & Adjust": "القياس والتعديل",
  Order: "أطلب",
  "Drag to orbit 360° · Scroll to zoom · Right-drag to pan": "دوّر بيدك 360° · قرّب وبعد · حرّك",
  "Loading 3D Hoodie Model...": "قاعد يحضّر المودالك 3D...",
  "Initializing 3D Studio...": "قاعد يحضّر الستوديو 3D...",
  "Start Designing": "إبدأ صمّم",
  Arrange: "ترتيب",
  "Select (V)": "إختار (V)",
  "Pan (H)": "حرّك (H)",
  "CENTER FOLD EDGE": "خط الطي في الوسط",
  "3D Physics Simulation": "محاكاة فيزيائية 3D",
  "Click piece to inspect in 3D": "إضغط على القطعة باش تشوفها 3D",
  "View Silhouette & Order": "شوف القطعة و أطلب",
  "Photoshoot Model": "صورة الموديل",
  "450 GSM Heavyweight Fleece Edition": "إصدار فليس ثقيل 450 غرام",
  "Back View · 450 GSM Heavyweight Fleece Edition": "عرض خلفي · إصدار فليس ثقيل 450 غرام",
  "Archival DTF Print": "طباعة DTF عالية الجودة",
  "Original Botanical Master Artwork": "الرسم النباتي الأصلي",
  "Clothing rail": "رفّ الدبش",
  Close: "سكّر",
  "Crop Artwork": "قصّ التصويرة",
  "Layer:": "الطبقة:",
  "Top Trim": "قصّ من الفوق",
  "Bottom Trim": "قصّ من اللتحت",
  "Left Trim": "قصّ من اليسار",
  "Right Trim": "قصّ من اليمين",
  Reset: "رجّع",
  Cancel: "إلغي",
  "Apply Crop": "طبّق القصّ",
  "Cropping...": "قاعد يقصّ...",
  "Add Custom Text (Arabic & Latin)": "أكتب كلام (عربي ولا فرونسي)",
  "Your Text": "الكلام متاعك",
  "Arabic RTL": "عربي من اليمين للشمال",
  LTR: "من الشمال لليمين",
  "Font Style (Google Fonts)": "نوع الخط",
  "Arabic Fonts": "خطوط عربية",
  "Latin Fonts": "خطوط لاتينية",
  "Text Color & Weight": "لون الخط والوزن",
  "Custom color": "لون مخصص",
  Preview: "معاينة",
  "Rendering...": "قاعد يرسم...",
  "Add Text Layer": "زيد الكلام",
  Rotation: "الدوران",
  "Rotation angle": "زاوية الدوران",
  "Search Products...": "لوّج على منتجات...",
  "Rail Showcase": "رفّ العرض",
  "3/4 Studio": "ستوديو 3/4",
  "From top (cm)": "من الفوق (صم)",
  "No artwork on this piece yet.": "ما فماش تصويرة على هالقطعة توّا.",
  "FRONT HALF": "نص القدّام",
  "BACK HALF": "نص التّالي",
  "Design your custom 450GSM hoodie piece-by-piece in real centimeters, then preview it live on the 3D GLB model.":
    "صمّم كابيشون 450 غرام قطعة بقطعة بالصم الحقيقي، وبعد شوفو مباشرة على المودالك 3D.",
  "1. Pick Size & Add Artwork:": "1. إختار القياس وزيد تصويرة:",
  "Choose M–XL and drop any transparent PNG, add Arabic/Latin text, or pick a built-in SILK DTF artwork.":
    "إختار من M لـ XL وحط تصويرة PNG شفافة، ولا زيد كلام عربي/لاتيني، ولا إختار رسمة SILK جاهزة.",
  "2. Transform in Real cm:": "2. عدّل بالصم الحقيقي:",
  "Drag, resize, rotate, or type exact centimeter dimensions and compare with A4 / credit card overlays.":
    "إسحب، كبّر، دوّر، ولا أكتب القياس بالصم وقارن مع ورقة A4 ولا كارطة بنكية.",
  "3. Inspect in 2D & 3D:": "3. شوف في 2D و 3D:",
  "Check the stitched flat pattern and orbit the live 3D": "شوف الموديل 2D المخيّط ودوّر المودالك 3D",
  "model.": "مباشرة.",
  Undone: "تراجعنا",
  "Artwork added. Drag handles to transform.": "التصويرة تزادت. إسحب المقابض باش تبدّلها.",
  "Please choose a PNG, JPG, or SVG image.": "إختار تصويرة PNG ولا JPG ولا SVG.",
  "Artwork deleted. Ctrl+Z to undo.": "التصويرة تفسّخت. Ctrl+Z باش ترجع.",
  "Design project (.json) downloaded": "المشروع (.json) تيليشارجا",
  "Add at least one artwork or text before ordering.": "زيد تصويرة ولا كلام قبل ما تطلب.",
  "Failed to look up hoodie size variant.": "ما لقيناش القياس المطلوب.",
  "Custom hoodie added to cart! Redirecting to checkout...":
    "الكابيشون تزاد في القفة! قاعدين نوديوك للخلاص...",
  "Network error while adding custom hoodie to cart.": "مشكل في الشبكة كي زدنا الكابيشون للقفة.",
  "2D preview PNG downloaded": "تصويرة 2D تيليشارجات",
  "Artwork cropped": "التصويرة تقصّت",
  "kept real cm size — resize manually or enable Auto-Adjust.":
    "خلّينا القياس الحقيقي بالصم — عدّل بيدك ولا شغّل التعديل التلقائي.",
  "artworks auto-upscaled proportionally.": "التصاور تكبّرو تلقائياً بنفس النسبة.",
  "Custom Studio Hoodie (450GSM)": "كابيشون مخصص من الستوديو (450 غرام)",
};

interface LanguageContextValue {
  lang: Lang;
  setLang: (l: Lang) => void;
  toggleLang: () => void;
  t: (enText: string) => string;
}

const LanguageContext = createContext<LanguageContextValue>({
  lang: "tn",
  setLang: () => {},
  toggleLang: () => {},
  t: (s) => TN_MAP[s] ?? s,
});

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>("tn");

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY) as Lang | null;
      if (saved === "tn" || saved === "en") {
        setLangState(saved);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  // Keep the document root in sync so native controls, scrollbars and
  // bidirectional text (Arabic + Latin/number runs) use the right direction.
  useEffect(() => {
    const root = document.documentElement;
    root.lang = lang === "tn" ? "ar-TN" : "en";
    root.dir = lang === "tn" ? "rtl" : "ltr";
  }, [lang]);

  const setLang = (next: Lang) => {
    setLangState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore
    }
  };

  const toggleLang = () => setLang(lang === "tn" ? "en" : "tn");

  const t = (enText: string) => (lang === "tn" ? TN_MAP[enText] ?? enText : enText);

  return (
    <LanguageContext.Provider value={{ lang, setLang, toggleLang, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLang() {
  return useContext(LanguageContext);
}

/**
 * Translate a plain English string anywhere in the tree, including Server
 * Components (it is a client component boundary, so it renders with the
 * default Darja locale on the server and switches instantly on the client).
 *
 * <Trans>Shop All</Trans>
 */
export function Trans({ children }: { children: string }) {
  const { t } = useLang();
  return <>{t(children)}</>;
}

export function dict(key: string): string {
  return TN_MAP[key] ?? key;
}

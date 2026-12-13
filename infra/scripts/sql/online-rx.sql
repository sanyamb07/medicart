-- Clears prescription medicines for online ordering, leaving out the ones that
-- must not be sold this way. Safe to run again; a pharmacist can change single
-- products afterwards (products.online_rx_approved, then restart the API).
--
-- Held back:
--  * controlled substances, and sedatives, opioids, stimulants, anaesthetics,
--    gabapentinoids, anabolic steroids and hormones open to misuse
--  * abortion and labour medicines; thalidomide-type medicines and isotretinoin
--  * cancer, transplant, fertility and narrow-margin medicines, biologics, and
--    animal medicines: these need a clinic, monitoring or a vet
--  * every injection: cold chain and administration cannot be assured by post
--  * anything whose active ingredient is not recorded: it cannot be checked
BEGIN;
CREATE TEMP TABLE held ON COMMIT DROP AS
SELECT p.id,
  (concat_ws(' ', p.name, p.generic_name, (SELECT string_agg(i.ingredient, ' ') FROM product_ingredients i WHERE i.product_id = p.id)) ~*
   '(z(opiclon|olpidem|aleplon)|azepam|azolam|clobazam|chlordiazepox|etizolam|barbit|tramadol|tapentadol|codein|codon|morphin|morphon|opium|buprenorph|butorphanol|nalbuphin|pentazocin|pethidin|methadone|fentanyl|dextropropoxyph|diphenoxylat|modafinil|methylphenidat|amphetamin|atomoxetin|ephedrin|phentermin|sibutramin|pregabalin|gabapentin|carisoprodol|ketamin|propofol|thiopent|sevofluran|isofluran|misoprost|mifeprist|dinoproston|carboprost|oxytocin|ergomet|ergonov|testosteron|nandrolon|stanozol|oxandrolon|oxymethol|methandien|trenbolon|boldenon|drostanolon|somatropin|thalidomid|lenalidomid|pomalidomid|isotretinoin|acitretin|atomexit|tofisopam|trihexyphenid|tianeptin|mesterol|mesteron|danazol|dehydroepiandro|growth hormone|gonadotro|menotro|follitro|stimulating hormone|erythropoie|enclomi|leuprol|relugolix|cerebrolysin|cerebroprotein|placenta|botulin|hyaluronidase|albumin|immunoglob|polidocanol|papaverin|alprostadil|kinase|\w+(tinib|ciclib|zumab|tuzumab)\M|cisplatin|methotrexat|cyclophosph|etoposid|fluorourac|tegafur|tipiracil|abirater|bicalut|anastroz|letroz|exemest|tamoxif|azathiop|cyclospor|sirolimus|selamectin|pimobendan|firocoxib|fenbendaz|febendaz|triclabend|levamisol|clozapin|lithium|digoxin|warfarin|flibanser|tranylcyp|mk-?677|sarm|udenafil|tirzep|dulaglut|liraglut|insulin)'
  ) AS risky,
  (concat_ws(' ', p.name, p.dosage_form, p.generic_name) ~* '(\minj|inject|\mvial|\mamp(oule)?s?\M|pre-?filled|infusion|\miv\M)') AS injected,
  COALESCE(btrim(p.generic_name), '') = '' AND NOT EXISTS (SELECT 1 FROM product_ingredients i WHERE i.product_id = p.id) AS unknown
 FROM products p WHERE p.requires_prescription AND p.is_active;
UPDATE products SET online_rx_approved = FALSE WHERE online_rx_approved;
UPDATE products p SET online_rx_approved = TRUE
  FROM held h
 WHERE h.id = p.id AND NOT h.risky AND NOT h.injected AND NOT h.unknown AND NOT p.is_controlled_substance
   AND p.sku NOT LIKE 'MC-%'; -- sample products with invented brands
SELECT count(*) FILTER (WHERE p.online_rx_approved) AS cleared,
       count(*) FILTER (WHERE h.risky OR h.injected OR p.is_controlled_substance) AS held_risk,
       count(*) FILTER (WHERE h.unknown AND NOT h.risky AND NOT h.injected AND NOT p.is_controlled_substance) AS held_unknown
  FROM held h JOIN products p ON p.id = h.id;
COMMIT;

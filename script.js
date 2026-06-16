
let appData = {
    classeurs: [],
    templates: [
        { id: "tpl_default_pnj", name: "Fiche PNJ Basique", fields: [{id:"f1", name:"Caractéristiques", type:"table", config:{rows:2, cols:3, prefilled:[["FOR","DEX","INT"],["","",""]]}}, {id:"f2", name:"Inventaire", type:"bulletlist"}] }
    ],
    activeClasseurId: null
};

let currentEditingCardId = null;
let cardInEditMode = false;
let isEditModeNotes = false;
let hideEmptyFields = false;
let uploadedImagesCache = [];
let currentFullscreenImageIndex = 0;

window.onload = function() {
    if(localStorage.getItem('mj_companion_ultimate_data')) {
        try { appData = JSON.parse(localStorage.getItem('mj_companion_ultimate_data')); } catch(e){}
    }
    renderClasseursMenu(); 
    renderTemplatesMenu(); 
    loadWorkspace();
};

function saveData() { localStorage.setItem('mj_companion_ultimate_data', JSON.stringify(appData)); }
function changeTheme(themeName) { document.documentElement.setAttribute('data-theme', themeName); }
function toggleMenu() { document.getElementById('sidebar').classList.toggle('open'); document.getElementById('overlay').classList.toggle('show'); }

function renderClasseursMenu() {
    const container = document.getElementById('classeursList'); container.innerHTML = '';
    appData.classeurs.forEach(c => {
        const item = document.createElement('div');
        item.className = `menu-item ${c.id === appData.activeClasseurId ? 'active' : ''}`;
        item.innerHTML = `<span onclick="selectClasseur('${c.id}')">📁 ${c.name}</span>`;
        container.appendChild(item);
    });
}

function promptCreateClasseur() {
    let name = prompt("Nom du nouveau classeur :");
    if (!name || !name.trim()) return;
    let newCl = { id: "cl_" + Date.now(), name: name.trim(), notes: "", cards: [] };
    appData.classeurs.push(newCl); appData.activeClasseurId = newCl.id;
    saveData(); renderClasseursMenu(); loadWorkspace(); toggleMenu();
}

function promptRenameClasseur() {
    let cl = appData.classeurs.find(c => c.id === appData.activeClasseurId); if(!cl) return;
    let currentName = prompt("Nouveau nom pour ce classeur :", cl.name);
    if(currentName && currentName.trim()) { cl.name = currentName.trim(); saveData(); renderClasseursMenu(); loadWorkspace(); }
}

function selectClasseur(id) { appData.activeClasseurId = id; isEditModeNotes = false; saveData(); renderClasseursMenu(); loadWorkspace(); toggleMenu(); }

function loadWorkspace() {
    let cl = appData.classeurs.find(c => c.id === appData.activeClasseurId);
    if(!cl) {
        document.getElementById('noClasseurState').style.display = "block";
        document.getElementById('classeurContentArea').style.display = "none";
        document.getElementById('currentWorkspaceTitle').innerText = "Aucun Classeur";
        document.getElementById('modeBtn').style.display = "none";
        return;
    }
    document.getElementById('noClasseurState').style.display = "none";
    document.getElementById('classeurContentArea').style.display = "flex";
    document.getElementById('modeBtn').style.display = "block";
    document.getElementById('currentWorkspaceTitle').innerText = cl.name;
    document.getElementById('notesEditor').value = cl.notes;
    updateWikiView(cl.notes); renderCardsIndex(); setNotesMode(false);
}

function deleteActiveClasseur() {
    if(confirm("Voulez-vous vraiment supprimer intégralement ce classeur ainsi que toutes ses fiches ?")) {
        appData.classeurs = appData.classeurs.filter(c => c.id !== appData.activeClasseurId);
        appData.activeClasseurId = appData.classeurs.length > 0 ? appData.classeurs[0].id : null;
        saveData(); renderClasseursMenu(); loadWorkspace();
    }
}

function setNotesMode(editMode) {
    const btn = document.getElementById('modeBtn'); const toolbar = document.getElementById('textToolbar');
    const editor = document.getElementById('notesEditor'); const view = document.getElementById('wikiView');
    isEditModeNotes = editMode;
    if(editMode) {
        btn.innerText = "Mode : Aperçu"; toolbar.style.display = "flex";
        editor.style.display = "block"; view.style.display = "none"; editor.focus();
    } else {
        btn.innerText = "Mode : Édition"; toolbar.style.display = "none";
        editor.style.display = "none"; view.style.display = "block"; updateWikiView(editor.value);
    }
}
function switchMode() { setNotesMode(!isEditModeNotes); }
function saveCurrentNotes() { let cl = appData.classeurs.find(c => c.id === appData.activeClasseurId); if(cl) { cl.notes = document.getElementById('notesEditor').value; saveData(); } }

function insertFormat(open, close) {
    const el = document.getElementById('notesEditor'); const start = el.selectionStart; const end = el.selectionEnd;
    el.value = el.value.substring(0, start) + open + el.value.substring(start, end) + close + el.value.substring(end);
    saveCurrentNotes(); el.focus();
}
function insertCustomLink() {
    let url = prompt("Adresse ou URL du lien :", "https://"); let text = prompt("Texte cliquable à afficher :");
    if(url && text) insertFormat(`[${text}](${url})`, '');
}

function updateWikiView(rawText) {
    let cl = appData.classeurs.find(c => c.id === appData.activeClasseurId);
    if(!cl || !rawText) { document.getElementById('wikiView').innerHTML = "<p style='opacity:0.5;'>Aucune note écrite.</p>"; return; }
    let html = rawText.replace(/\n/g, '<br>');
    html = html.replace(/\*\*(.*?)\*\*/g, '<b>$1</b>');
    html = html.replace(/\*(.*?)\*/g, '<i>$1</i>');
    html = html.replace(/\[(.*?)\]\((.*?)\)/g, '<a href="$2" target="_blank" class="wiki-link">$1</a>');
    cl.cards.forEach(card => {
        let escapeName = card.name.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
        let regex = new RegExp(`\\b(${escapeName})\\b`, 'gi');
        html = html.replace(regex, `<span class="wiki-link" onclick="viewCardDirectly('${card.id}')">$1</span>`);
    });
    document.getElementById('wikiView').innerHTML = html;
}

function switchTab(e, id) {
    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    document.getElementById(id).classList.add('active'); e.currentTarget.classList.add('active');
}

let currentEditingTemplateId = null;
function renderTemplatesMenu() {
    const container = document.getElementById('templatesList'); container.innerHTML = '';
    appData.templates.forEach(t => {
        const item = document.createElement('div'); item.className = "menu-item";
        item.innerHTML = `<span onclick="openTemplateEditor('${t.id}')">⚙️ ${t.name}</span>
        <div style="display:flex; gap:2px;">
            <button onclick="exportSingleTemplate('${t.id}', event)">📤</button>
            <button onclick="deleteTemplate('${t.id}', event)" style="background:#d32f2f; color:#fff;">🗑️</button>
        </div>`;
        container.appendChild(item);
    });
}

function openTemplateEditor(id = null) {
    currentEditingTemplateId = id; document.getElementById('tplFieldsBuilder').innerHTML = '';
    if(id) {
        let tpl = appData.templates.find(t => t.id === id); document.getElementById('tplName').value = tpl.name;
        tpl.fields.forEach(f => addTemplateFieldRow(f.name, f.type, f.config, f.value));
    } else {
        document.getElementById('tplName').value = ''; addTemplateFieldRow('Description', 'textarea');
    }
    document.getElementById('templateManagerView').classList.add('open');
}

function addTemplateFieldRow(name = '', type = 'text', config = {}, value = null) {
    let container = document.getElementById('tplFieldsBuilder');
    let fid = "tpl_f_" + Date.now() + "_" + Math.random().toString(36).substr(2, 5);
    let fieldWrapper = document.createElement('div'); fieldWrapper.className = "form-group bubble-row";
    fieldWrapper.setAttribute('data-fid', fid); fieldWrapper.setAttribute('data-type', type);
    fieldWrapper.setAttribute('data-config', JSON.stringify(config));
    
    let labelHtml = `<label><input type="text" value="${name || getBubbleDefaultName(type)}" class="field-label-input bubble-name" placeholder="Nom de la bulle" style="width:60%; padding:2px; font-weight:bold;">
        <div class="bubble-order-btns" style="flex-direction:row; gap:1px;">
            <button onclick="moveBubbleForm(this, -1)">▲</button> <button onclick="moveBubbleForm(this, 1)">▼</button>
            <button onclick="this.closest('.form-group').remove()" style="background:#d32f2f; color:#fff; padding:1px 4px;">✕</button>
        </div>
    </label>`;
    
    let inputHtml = '';
    if(type === 'text') inputHtml = `<input type="text" class="field-val" value="${value || ''}">`;
    else if(type === 'textarea' || type === 'replica' || type === 'rules' || type === 'postit') inputHtml = `<textarea class="field-val" rows="3">${value || ''}</textarea>`;
    else if(type === 'bulletlist' || type === 'media') inputHtml = `<textarea class="field-val" placeholder="Une ligne par élément...">${value || ''}</textarea>`;
    else if(type === 'todo') inputHtml = `<textarea class="field-val" placeholder="Entrez vos objectifs (un par ligne)...">${value || ''}</textarea>`;
    else if(type === 'checkboxes') {
        let count = value ? value.length : (config.count || 4); 
        let prefix = config.prefix || 'Case';
        inputHtml = `<div style="display:flex; flex-direction:column; gap:4px;">
            <div style="font-size:11px;">Préfixe: <input type="text" class="sub-cfg-prefix" value="${prefix}" style="width:70px; display:inline;"> Nombre de cases : <input type="number" class="sub-cfg-count" value="${count}" style="width:50px; display:inline;"></div>
            <div class="checkbox-line">`;
        for(let i=0; i<count; i++) { 
            let checked = (value && value[i]) ? 'checked' : ''; 
            inputHtml += `<label><input type="checkbox" class="field-sub-check" ${checked}> #${i+1}</label>`; 
        }
        inputHtml += `</div></div>`;
    }
    else if(type === 'table') {
        let r = config.rows !== undefined ? config.rows : 2; 
        let c = config.cols !== undefined ? config.cols : 2;
        inputHtml = `<div style="font-size:11px; margin-bottom:4px;">
            Lignes : <input type="number" class="sub-cfg-rows" value="${r}" style="width:45px; display:inline;" onchange="resizeTableGridForm(this)">
            Colonnes : <input type="number" class="sub-cfg-cols" value="${c}" style="width:45px; display:inline;" onchange="resizeTableGridForm(this)">
        </div><div style="overflow-x:auto;"><table class="form-builder-table">`;
        for(let i=0; i<r; i++) {
            inputHtml += `<tr>`;
            for(let j=0; j<c; j++) {
                let cellVal = ''; if(value && value[i]) cellVal = value[i][j] || '';
                inputHtml += `<td><input type="text" class="table-cell-val" value="${cellVal}" style="padding:2px; font-size:11px;"></td>`;
            }
            inputHtml += `</tr>`;
        }
        inputHtml += `</table></div>`;
    }
    else if(type === 'counter') {
        let maxVal = (config.max !== undefined) ? config.max : 20;
        let currentVal = value !== null ? value : maxVal;
        inputHtml = `<div style="display:flex; flex-direction:column; gap:4px;">
            <div style="display:flex; gap:10px; align-items:center;">Valeur Actuelle : <input type="number" class="field-val" value="${currentVal}" style="width:70px;"></div>
            <div style="display:flex; gap:10px; align-items:center;">Maximum modifiable : <input type="number" class="sub-cfg-max" value="${maxVal}" style="width:70px;"></div>
        </div>`;
    }
    else if(type === 'select') {
        let optsStr = config.options || 'Amical, Neutre, Hostile';
        let opts = optsStr.split(',').map(o=>o.trim());
        inputHtml = `<div style="display:flex; flex-direction:column; gap:4px;">
            <div style="font-size:11px;">Options éditables : <input type="text" class="sub-cfg-options" value="${optsStr}"></div>
            <select class="field-val">`;
        opts.forEach(o => { inputHtml += `<option value="${o}" ${value === o ? 'selected' : ''}>${o}</option>`; });
        inputHtml += `</select></div>`;
    }
    else if(type === 'dice') {
        let form = config.formula || '1d20';
        let mapping = config.mapping || '';
        inputHtml = `<div style="display:flex; flex-direction:column; gap:4px;">
            <div>Formule Dé : <input type="text" class="sub-cfg-formula" value="${form}" style="width:60px;"></div>
            <div>Correspondances narratives : <input type="text" class="sub-cfg-mapping" value="${mapping}" placeholder="1:Échec, 20:Critique" style="width:100%;"></div>
            <div>Complément/Label Express : <input type="text" class="field-val" value="${value || ''}" placeholder="Ex: Force (+3)"></div>
        </div>`;
    }
    else if(type === 'relation') {
        inputHtml = `<textarea class="field-val" rows="3" placeholder="Ex:\nFiche:Le Roi | Relation:Serviteur\nFiche:Le Dragon | Relation:Ennemi">${value || ''}</textarea>`;
    }
    else if(type === 'sensoriel') {
        let catsStr = config.categories || '👁️ Visuel,👂 Sonore,👃 Odorat,🌡️ Ambiance';
        let catsArr = catsStr.split(',').map(c => c.trim()).filter(c => c);
        let sVal = value || {};
        inputHtml = `<div style="font-size:11px; margin-bottom:4px;">Personnaliser les catégories (virgules) : <input type="text" class="sub-cfg-categories" value="${catsStr}"></div>`;
        inputHtml += `<div class="sensoriel-grid-inputs" style="display:flex; flex-direction:column; gap:4px;">`;
        catsArr.forEach(cat => {
            let fillVal = sVal[cat] || '';
            inputHtml += `<div>${cat} : <input type="text" class="sens-custom-input" data-cat="${cat}" value="${fillVal}"></div>`;
        });
        inputHtml += `</div>`;
    }
    else if(type === 'reputation') {
        let rVal = value !== null ? value : 0;
        inputHtml = `<div style="display:flex; gap:10px; align-items:center;"><input type="range" class="field-val" min="-100" max="100" value="${rVal}"></div>`;
    }
    else if(type === 'clock') {
        let cVal = (value && value.segmentsCochés !== undefined) ? value.segmentsCochés : 0;
        let texts = (value && value.texts) ? value.texts : ["", "", "", "", "", ""];
        inputHtml = `<div style="display:flex; flex-direction:column; gap:4px;">
            <input type="hidden" class="field-val-clock-segs" value="${cVal}">
            <span style="font-size:11px; font-weight:bold;">Paliers (3h, 6h, 9h, 10h, 11h, 12h) :</span>
            <div>3h : <input type="text" class="clk-txt-0" value="${texts[0] || ''}"></div>
            <div>6h : <input type="text" class="clk-txt-1" value="${texts[1] || ''}"></div>
            <div>9h : <input type="text" class="clk-txt-2" value="${texts[2] || ''}"></div>
            <div>10h : <input type="text" class="clk-txt-3" value="${texts[3] || ''}"></div>
            <div>11h : <input type="text" class="clk-txt-4" value="${texts[4] || ''}"></div>
            <div>12h : <input type="text" class="clk-txt-5" value="${texts[5] || ''}"></div>
        </div>`;
    }
    else if(type === 'status') {
        let baseOpts = config.options || 'Empoisonné, Invisible, Assommé, Blessé grave';
        let currentActive = Array.isArray(value) ? value : [];
        inputHtml = `<div style="display:flex; flex-direction:column; gap:4px;">
            <div style="font-size:11px;">Liste des choix : <input type="text" class="sub-cfg-options" value="${baseOpts}"></div>
            <div class="badge-grid">`;
        baseOpts.split(',').map(s=>s.trim()).filter(s=>s).forEach(st => {
            let active = currentActive.includes(st) ? 'active' : '';
            inputHtml += `<button type="button" class="badge-toggle ${active}" onclick="this.classList.toggle('active')">${st}</button>`;
        });
        inputHtml += `</div></div>`;
    }
    else if(type === 'combat') {
        let listStats = Array.isArray(value) ? value : [{name:'🛡️ CA', val:'10'}, {name:'⚡ INIT', val:'+0'}, {name:'👁️ PASSIVE', val:'10'}];
        inputHtml = `<div class="sub-combat-builder" style="display:flex; flex-direction:column; gap:4px;">`;
        listStats.forEach(st => {
            inputHtml += `<div style="display:flex; gap:4px; align-items:center;">
                Nom : <input type="text" class="cmb-name" value="${st.name}" style="width:90px;">
                Valeur : <input type="text" class="cmb-val" value="${st.val}" style="width:60px;">
                <button type="button" onclick="this.parentNode.remove()" style="padding:2px 4px; background:#d32f2f; color:#fff;">✕</button>
            </div>`;
        });
        inputHtml += `</div><button type="button" onclick="let div=document.createElement('div'); div.style.display='flex'; div.style.gap='4px'; div.innerHTML='Nom : <input type=text class=cmb-name value=\\'Stat\\' style=\\'width:90px;\\'> Valeur : <input type=text class=cmb-val value=\\'0\\' style=\\'width:60px;\\'> <button type=button onclick=this.parentNode.remove() style=\\'padding:2px 4px; background:#d32f2f; color:#fff;\\'>✕</button>'; this.previousElementSibling.appendChild(div);" style="font-size:11px; margin-top:4px; width:fit-content;">+ Ajouter une Statistique</button>`;
    }
    else if(type === 'zoom') {
        inputHtml = `<textarea class="field-val" rows="3" placeholder="Ex:\nBureau | Tiroir secret\nCheminée | Passage secret">${value || ''}</textarea>`;
    }
    else if(type === 'atmosphere') {
        let atVal = value || { current:'Jour', list: [{mode:'Jour', desc:''}, {mode:'Nuit', desc:''}, {mode:'Brume', desc:''}] };
        inputHtml = `<div class="sub-atmosphere-builder" style="display:flex; flex-direction:column; gap:5px;">
            <input type="hidden" class="atm-current-hidden" value="${atVal.current}">
            <span style="font-size:11px; font-weight:bold;">Liste des Atmosphères Possibles :</span>`;
        atVal.list.forEach(item => {
            inputHtml += `<div style="display:flex; flex-direction:column; gap:2px; background:rgba(0,0,0,0.03); padding:4px; border-radius:4px;">
                <div style="display:flex; justify-content:space-between; align-items:center;">
                    Type : <input type="text" class="atm-mode-name" value="${item.mode}" style="width:120px; font-weight:bold;">
                    <button type="button" onclick="this.parentNode.parentNode.remove()" style="padding:2px 4px; background:#d32f2f; color:#fff; font-size:10px;">✕</button>
                </div>
                <input type="text" class="atm-mode-desc" placeholder="Description..." value="${item.desc}">
            </div>`;
        });
        inputHtml += `</div><button type="button" onclick="let d=document.createElement('div'); d.style.display='flex'; d.style.flexDirection='column'; d.style.gap='2px'; d.style.background='rgba(0,0,0,0.03)'; d.style.padding='4px'; d.innerHTML='<div style=\\'display:flex; justify-content:space-between;\\'>Nom: <input type=text class=atm-mode-name value=\\'Nouvelle Ambiance\\' style=\\'width:120px;\\'> <button type=button onclick=this.parentNode.parentNode.remove() style=\\'background:#d32f2f; color:#fff; font-size:10px; padding:2px 4px;\\'>✕</button></div><input type=text class=atm-mode-desc placeholder=\\'Description...\\'>'; this.previousElementSibling.appendChild(d);" style="font-size:11px; margin-top:4px; width:fit-content;">+ Ajouter une Atmosphère</button>`;
    }
    else if(type === 'ecosystem') {
        let formD = config.dice || '1d6';
        let ecoList = Array.isArray(value) ? value : [{dice:'1', res:''}, {dice:'2', res:''}, {dice:'3', res:''}];
        inputHtml = `<div style="font-size:11px; margin-bottom:4px;">Dé de table (ex: 1d6, 1d20) : <input type="text" class="sub-cfg-dice" value="${formD}" style="width:60px;"></div>`;
        inputHtml += `<div class="sub-eco-builder" style="display:flex; flex-direction:column; gap:4px;">`;
        ecoList.forEach(item => {
            inputHtml += `<div style="display:flex; gap:4px; align-items:center;">
                🎲 Score : <input type="text" class="eco-dice" value="${item.dice}" style="width:60px; font-weight:bold;">
                Résultat : <input type="text" class="eco-res" value="${item.res}" style="flex:1;">
                <button type="button" onclick="this.parentNode.remove()" style="padding:2px 4px; background:#d32f2f; color:#fff;">✕</button>
            </div>`;
        });
        inputHtml += `</div><button type="button" onclick="let dv=document.createElement('div'); dv.style.display='flex'; dv.style.gap='4px'; dv.innerHTML='🎲 Score: <input type=text class=eco-dice value=\\'1\\' style=\\'width:60px;\\'> Résultat : <input type=text class=eco-res style=\\'flex:1;\\'> <button type=button onclick=this.parentNode.remove() style=\\'padding:2px 4px; background:#d32f2f; color:#fff;\\'>✕</button>'; this.previousElementSibling.appendChild(dv);" style="font-size:11px; margin-top:4px; width:fit-content;">+ Ajouter une Ligne</button>`;
    }

    fieldWrapper.innerHTML = labelHtml + inputHtml; container.appendChild(fieldWrapper);
}

function getBubbleDefaultName(type) {
    const names = { text:"Info", textarea:"Description", table:"Statistiques", checkboxes:"Cases à Cocher", bulletlist:"Éléments", counter:"Points de Vie", select:"Statut / Alignement", dice:"Jet de Compétence", relation:"Réseau de Relations", replica:"Citations & Rumeurs", sensoriel:"Description Sensorielle", reputation:"Jauge de Réputation", clock:"Horloge de Menace", status:"États & Altérations", combat:"Statistiques Express", postit:"Notes Flash (Post-it)", media:"Pièces Jointes & Médias", todo:"Objectifs & Quêtes", zoom:"Points d'Intérêt (Zoom)", atmosphere:"Atmosphère Évolutive", ecosystem:"Rencontres Aléatoires", rules:"Effets de Zone & Règles" };
    return names[type] || '';
}

function moveBubbleRow(btn, dir) {
    const row = btn.closest('.bubble-row');
    if(dir === -1 && row.previousElementSibling) row.parentNode.insertBefore(row, row.previousElementSibling);
    if(dir === 1 && row.nextElementSibling) row.parentNode.insertBefore(row.nextElementSibling, row);
}

function saveTemplate() {
    let name = document.getElementById('tplName').value.trim(); if(!name) return alert("Le nom du modèle est requis");
    let rows = document.querySelectorAll('#tplFieldsBuilder .bubble-row'); let fields = [];
    
    rows.forEach((group) => {
        let fName = group.querySelector('.bubble-name').value.trim() || 'Champ Sans Nom'; let fType = group.getAttribute('data-type');
        let config = {};
        let finalValue = '';
        
        if(fType === 'text' || fType === 'textarea' || fType === 'bulletlist' || fType === 'relation' || fType === 'reputation' || fType === 'postit' || fType === 'todo' || fType === 'media' || fType === 'zoom' || fType === 'replica' || fType === 'rules') { 
            finalValue = group.querySelector('.field-val') ? group.querySelector('.field-val').value : ''; 
        }
        else if(fType === 'checkboxes') { 
            config.prefix = group.querySelector('.sub-cfg-prefix').value.trim() || 'Case';
            config.count = parseInt(group.querySelector('.sub-cfg-count').value) || 4;
            finalValue = []; 
            group.querySelectorAll('.field-sub-check').forEach(c => finalValue.push(c.checked));
            while(finalValue.length < config.count) finalValue.push(false);
        }
        else if(fType === 'table') {
            config.rows = parseInt(group.querySelector('.sub-cfg-rows').value) || 2;
            config.cols = parseInt(group.querySelector('.sub-cfg-cols').value) || 2;
            finalValue = [];
            group.querySelectorAll('.form-builder-table tr').forEach(tr => { let rowCells = []; tr.querySelectorAll('.table-cell-val').forEach(input => rowCells.push(input.value)); finalValue.push(rowCells); });
        }
        else if(fType === 'counter') {
            config.max = parseInt(group.querySelector('.sub-cfg-max').value) || 20;
            finalValue = group.querySelector('.field-val') ? (parseInt(group.querySelector('.field-val').value) || 0) : config.max;
        }
        else if(fType === 'select') {
            config.options = group.querySelector('.sub-cfg-options').value;
            finalValue = group.querySelector('.field-val') ? group.querySelector('.field-val').value : '';
        }
        else if(fType === 'dice') {
            config.formula = group.querySelector('.sub-cfg-formula').value || '1d20';
            config.mapping = group.querySelector('.sub-cfg-mapping').value || '';
            finalValue = group.querySelector('.field-val') ? group.querySelector('.field-val').value : '';
        }
        else if(fType === 'sensoriel') {
            config.categories = group.querySelector('.sub-cfg-categories').value || '👁️ Visuel,👂 Sonore,👃 Odorat,🌡️ Ambiance';
            finalValue = {};
            group.querySelectorAll('.sens-custom-input').forEach(inp => {
                let cName = inp.getAttribute('data-cat'); finalValue[cName] = inp.value;
            });
        }
        else if(fType === 'status') {
            config.options = group.querySelector('.sub-cfg-options').value;
            finalValue = []; group.querySelectorAll('.badge-toggle.active').forEach(b => finalValue.push(b.innerText));
        }
        else if(fType === 'combat') {
            finalValue = [];
            group.querySelectorAll('.sub-combat-builder div').forEach(div => {
                finalValue.push({name: div.querySelector('.cmb-name').value, val: div.querySelector('.cmb-val').value});
            });
        }
        else if(fType === 'clock') {
            let cVal = group.querySelector('.field-val-clock-segs') ? parseInt(group.querySelector('.field-val-clock-segs').value) : 0;
            let texts = [
                group.querySelector('.clk-txt-0').value, group.querySelector('.clk-txt-1').value,
                group.querySelector('.clk-txt-2').value, group.querySelector('.clk-txt-3').value,
                group.querySelector('.clk-txt-4').value, group.querySelector('.clk-txt-5').value
            ];
            finalValue = { segmentsCochés: cVal, texts: texts };
        }
        else if(fType === 'atmosphere') {
            let curr = group.querySelector('.atm-current-hidden').value || 'Jour';
            let list = [];
            group.querySelectorAll('.sub-atmosphere-builder > div').forEach(div => {
                list.push({ mode: div.querySelector('.atm-mode-name').value, desc: div.querySelector('.atm-mode-desc').value });
            });
            finalValue = { current: curr, list: list };
        }
        else if(fType === 'ecosystem') {
            config.dice = group.querySelector('.sub-cfg-dice').value || '1d6';
            finalValue = [];
            group.querySelectorAll('.sub-eco-builder div').forEach(div => {
                finalValue.push({ dice: div.querySelector('.eco-dice').value, res: div.querySelector('.eco-res').value });
            });
        }

        if(fName) fields.push({ id: "f_" + Date.now() + "_" + Math.random().toString(36).substr(2,4), name: fName, type: fType, value: finalValue, config });
    });

    if(!currentEditingTemplateId) { appData.templates.push({ id: "tpl_" + Date.now(), name, fields }); } 
    else { let tpl = appData.templates.find(t => t.id === currentEditingTemplateId); if(tpl) { tpl.name = name; tpl.fields = fields; } }
    saveData(); renderTemplatesMenu(); closeTemplateEditor();
}

function deleteTemplate(id, e) { e.stopPropagation(); if(confirm("Supprimer ce modèle ?")) { appData.templates = appData.templates.filter(t => t.id !== id); saveData(); renderTemplatesMenu(); } }
function closeTemplateEditor() { document.getElementById('templateManagerView').classList.remove('open'); }
function exportSingleTemplate(id, e) { e.stopPropagation(); let tpl = appData.templates.find(t=>t.id===id); if(tpl) downloadJSON(tpl, `template_${tpl.name}.json`); }

function renderCardsIndex() {
    const grid = document.getElementById('cardsGrid'); grid.innerHTML = '';
    let cl = appData.classeurs.find(c => c.id === appData.activeClasseurId); if(!cl) return;
    let q = document.getElementById('searchBar').value.toLowerCase().trim();
    cl.cards.filter(card => !q || card.tags.some(t => t.toLowerCase().includes(q))).forEach(card => {
        let item = document.createElement('div'); item.className = "card-item"; item.style.borderColor = card.color || "var(--border-color)";
        let bg = card.images && card.images.length > 0 ? `background-image:url(${card.images[0]})` : '';
        item.innerHTML = `<div class="card-thumb" style="${bg}"></div><div class="card-title">${card.name}</div><div class="card-tags">${card.tags.map(t=>'#'+t).join(' ')}</div>`;
        item.onclick = () => viewCardDirectly(card.id); grid.appendChild(item);
    });
}

function viewCardDirectly(id) {
    currentEditingCardId = id; let cl = appData.classeurs.find(c => c.id === appData.activeClasseurId); let card = cl.cards.find(c => c.id === id);
    document.getElementById('cardViewHeaderTitle').innerText = card.name; 
    uploadedImagesCache = card.images || [];
    setupCardConsultationView(card);
    setCardEditVisualMode(false);
    document.getElementById('cardView').classList.add('open');
}

function handleImageFilesUpload(event) {
    let files = event.target.files; if(!files.length) return;
    let readPromises = Array.from(files).map(file => {
        return new Promise((res) => {
            let r = new FileReader(); r.onload = (e) => res(e.target.result); r.readAsDataURL(file);
        });
    });
    Promise.all(readPromises).then(base64Images => {
        uploadedImagesCache = uploadedImagesCache.concat(base64Images);
        renderImageThumbnails(uploadedImagesCache, 'cardFormImageThumbs');
    });
}

function renderImageThumbnails(images, containerId) {
    const container = document.getElementById(containerId); container.innerHTML = '';
    images.forEach((imgData, index) => {
        const thumb = document.createElement('div');
        thumb.className = 'gallery-thumb';
        thumb.style.backgroundImage = `url(${imgData})`;
        thumb.onclick = () => openFullscreenImage(images, index);
        container.appendChild(thumb);
    });
}

function openFullscreenImage(images, index) {
    currentFullscreenImageIndex = index;
    const viewer = document.getElementById('imageFullscreenViewer');
    const imgElement = document.getElementById('fullscreenImage');
    imgElement.src = images[index];
    viewer.classList.add('open');
}

function navigateFullscreenImage(direction) {
    const card = appData.classeurs.find(c => c.id === appData.activeClasseurId).cards.find(c => c.id === currentEditingCardId);
    const images = card.images || [];
    currentFullscreenImageIndex += direction;
    if (currentFullscreenImageIndex < 0) currentFullscreenImageIndex = images.length - 1;
    if (currentFullscreenImageIndex >= images.length) currentFullscreenImageIndex = 0;
    document.getElementById('fullscreenImage').src = images[currentFullscreenImageIndex];
}

function closeFullscreenImage() {
    document.getElementById('imageFullscreenViewer').classList.remove('open');
}

function openCardForm() {
    currentEditingCardId = null; uploadedImagesCache = [];
    let select = document.getElementById('cardFormTemplate'); select.innerHTML = '<option value="custom">-- Choisir un modèle existant --</option>';
    appData.templates.forEach(t => select.innerHTML += `<option value="${t.id}">${t.name}</option>`);
    document.getElementById('cardFormName').value = ''; document.getElementById('cardFormTags').value = '';
    document.getElementById('cardFormImgFile').value = '';
    renderImageThumbnails([], 'cardFormImageThumbs');
    document.getElementById('dynamicFieldsContainer').innerHTML = '';
    addDynamicFieldToForm('Description', 'textarea');
    setCardEditVisualMode(true); document.getElementById('cardView').classList.add('open');
}

function applyTemplateToCardForm() {
    let tplId = document.getElementById('cardFormTemplate').value; let tpl = appData.templates.find(t => t.id === tplId);
    document.getElementById('dynamicFieldsContainer').innerHTML = '';
    if(tpl) { tpl.fields.forEach(f => addDynamicFieldToForm(f.name, f.type, f.config, f.value)); }
}

function addDynamicFieldToForm(name = '', type = 'text', config = {}, value = null) {
    let container = document.getElementById('dynamicFieldsContainer');
    let fid = "df_" + Date.now() + "_" + Math.random().toString(36).substr(2, 5);
    let fieldWrapper = document.createElement('div'); fieldWrapper.className = "form-group";
    fieldWrapper.setAttribute('data-fid', fid); fieldWrapper.setAttribute('data-type', type);
    fieldWrapper.setAttribute('data-config', JSON.stringify(config));
    
    let labelHtml = `<label><input type="text" value="${name || getBubbleDefaultName(type)}" class="field-label-input" placeholder="Nom de la bulle" style="width:60%; padding:2px; font-weight:bold;">
        <div class="bubble-order-btns" style="flex-direction:row; gap:1px;">
            <button onclick="moveBubbleForm(this, -1)">▲</button> <button onclick="moveBubbleForm(this, 1)">▼</button>
            <button onclick="this.closest('.form-group').remove()" style="background:#d32f2f; color:#fff; padding:1px 4px;">✕</button>
        </div>
    </label>`;
    
    let inputHtml = '';
    if(type === 'text') inputHtml = `<input type="text" class="field-val" value="${value || ''}">`;
    else if(type === 'textarea' || type === 'rules' || type === 'replica' || type === 'postit') inputHtml = `<textarea class="field-val" rows="3">${value || ''}</textarea>`;
    else if(type === 'bulletlist' || type === 'media') inputHtml = `<textarea class="field-val" placeholder="Une ligne par élément...">${value || ''}</textarea>`;
    else if(type === 'todo') inputHtml = `<textarea class="field-val" placeholder="Entrez vos objectifs (un par ligne)...">${value || ''}</textarea>`;
    else if(type === 'checkboxes') {
        let count = value ? value.length : (config.count || 4); 
        let prefix = config.prefix || 'Case';
        inputHtml = `<div style="display:flex; flex-direction:column; gap:4px;">
            <div style="font-size:11px;">Préfixe: <input type="text" class="sub-cfg-prefix" value="${prefix}" style="width:70px; display:inline;"> Nombre de cases : <input type="number" class="sub-cfg-count" value="${count}" style="width:50px; display:inline;"></div>
            <div class="checkbox-line">`;
        for(let i=0; i<count; i++) { 
            let checked = (value && value[i]) ? 'checked' : ''; 
            inputHtml += `<label><input type="checkbox" class="field-sub-check" ${checked}> #${i+1}</label>`; 
        }
        inputHtml += `</div></div>`;
    }
    else if(type === 'table') {
        let r = config.rows !== undefined ? config.rows : 2; 
        let c = config.cols !== undefined ? config.cols : 2;
        inputHtml = `<div style="font-size:11px; margin-bottom:4px;">
            Lignes : <input type="number" class="sub-cfg-rows" value="${r}" style="width:45px; display:inline;" onchange="resizeTableGridForm(this)">
            Colonnes : <input type="number" class="sub-cfg-cols" value="${c}" style="width:45px; display:inline;" onchange="resizeTableGridForm(this)">
        </div><div style="overflow-x:auto;"><table class="form-builder-table">`;
        for(let i=0; i<r; i++) {
            inputHtml += `<tr>`;
            for(let j=0; j<c; j++) {
                let cellVal = ''; if(value && value[i]) cellVal = value[i][j] || '';
                inputHtml += `<td><input type="text" class="table-cell-val" value="${cellVal}" style="padding:2px; font-size:11px;"></td>`;
            }
            inputHtml += `</tr>`;
        }
        inputHtml += `</table></div>`;
    }
    else if(type === 'counter') {
        let maxVal = (config.max !== undefined) ? config.max : 20;
        let currentVal = value !== null ? value : maxVal;
        inputHtml = `<div style="display:flex; flex-direction:column; gap:4px;">
            <div style="display:flex; gap:10px; align-items:center;">Valeur Actuelle : <input type="number" class="field-val" value="${currentVal}" style="width:70px;"></div>
            <div style="display:flex; gap:10px; align-items:center;">Maximum modifiable : <input type="number" class="sub-cfg-max" value="${maxVal}" style="width:70px;"></div>
        </div>`;
    }
    else if(type === 'select') {
        let optsStr = config.options || 'Amical, Neutre, Hostile';
        let opts = optsStr.split(',').map(o=>o.trim());
        inputHtml = `<div style="display:flex; flex-direction:column; gap:4px;">
            <div style="font-size:11px;">Options éditables : <input type="text" class="sub-cfg-options" value="${optsStr}"></div>
            <select class="field-val">`;
        opts.forEach(o => { inputHtml += `<option value="${o}" ${value === o ? 'selected' : ''}>${o}</option>`; });
        inputHtml += `</select></div>`;
    }
    else if(type === 'dice') {
        let form = config.formula || '1d20';
        let mapping = config.mapping || '';
        inputHtml = `<div style="display:flex; flex-direction:column; gap:4px;">
            <div>Formule Dé : <input type="text" class="sub-cfg-formula" value="${form}" style="width:60px;"></div>
            <div>Correspondances narratives : <input type="text" class="sub-cfg-mapping" value="${mapping}" placeholder="1:Échec, 20:Critique" style="width:100%;"></div>
            <div>Complément/Label Express : <input type="text" class="field-val" value="${value || ''}" placeholder="Ex: Force (+3)"></div>
        </div>`;
    }
    else if(type === 'relation') {
        inputHtml = `<textarea class="field-val" rows="3" placeholder="Ex:\nFiche:Le Roi | Relation:Serviteur\nFiche:Le Dragon | Relation:Ennemi">${value || ''}</textarea>`;
    }
    else if(type === 'sensoriel') {
        let catsStr = config.categories || '👁️ Visuel,👂 Sonore,👃 Odorat,🌡️ Ambiance';
        let catsArr = catsStr.split(',').map(c => c.trim()).filter(c => c);
        let sVal = value || {};
        inputHtml = `<div style="font-size:11px; margin-bottom:4px;">Personnaliser les catégories (virgules) : <input type="text" class="sub-cfg-categories" value="${catsStr}" onchange="alert('Modifications appliquées à la prochaine sauvegarde.')"></div>`;
        inputHtml += `<div class="sensoriel-grid-inputs" style="display:flex; flex-direction:column; gap:4px;">`;
        catsArr.forEach(cat => {
            let fillVal = sVal[cat] || '';
            inputHtml += `<div>${cat} : <input type="text" class="sens-custom-input" data-cat="${cat}" value="${fillVal}"></div>`;
        });
        inputHtml += `</div>`;
    }
    else if(type === 'reputation') {
        let rVal = value !== null ? value : 0;
        inputHtml = `<div style="display:flex; gap:10px; align-items:center;"><input type="range" class="field-val" min="-100" max="100" value="${rVal}"></div>`;
    }
    else if(type === 'clock') {
        let cVal = (value && value.segmentsCochés !== undefined) ? value.segmentsCochés : 0;
        let texts = (value && value.texts) ? value.texts : ["", "", "", "", "", ""];
        inputHtml = `<div style="display:flex; flex-direction:column; gap:4px;">
            <input type="hidden" class="field-val-clock-segs" value="${cVal}">
            <span style="font-size:11px; font-weight:bold;">Paliers (3h, 6h, 9h, 10h, 11h, 12h) :</span>
            <div>3h : <input type="text" class="clk-txt-0" value="${texts[0] || ''}"></div>
            <div>6h : <input type="text" class="clk-txt-1" value="${texts[1] || ''}"></div>
            <div>9h : <input type="text" class="clk-txt-2" value="${texts[2] || ''}"></div>
            <div>10h : <input type="text" class="clk-txt-3" value="${texts[3] || ''}"></div>
            <div>11h : <input type="text" class="clk-txt-4" value="${texts[4] || ''}"></div>
            <div>12h : <input type="text" class="clk-txt-5" value="${texts[5] || ''}"></div>
        </div>`;
    }
    else if(type === 'status') {
        let baseOpts = config.options || 'Empoisonné, Invisible, Assommé, Blessé grave';
        let currentActive = Array.isArray(value) ? value : [];
        inputHtml = `<div style="display:flex; flex-direction:column; gap:4px;">
            <div style="font-size:11px;">Liste des choix : <input type="text" class="sub-cfg-options" value="${baseOpts}"></div>
            <div class="badge-grid">`;
        baseOpts.split(',').map(s=>s.trim()).filter(s=>s).forEach(st => {
            let active = currentActive.includes(st) ? 'active' : '';
            inputHtml += `<button type="button" class="badge-toggle ${active}" onclick="this.classList.toggle('active')">${st}</button>`;
        });
        inputHtml += `</div></div>`;
    }
    else if(type === 'combat') {
        let listStats = Array.isArray(value) ? value : [{name:'🛡️ CA', val:'10'}, {name:'⚡ INIT', val:'+0'}, {name:'👁️ PASSIVE', val:'10'}];
        inputHtml = `<div class="sub-combat-builder" style="display:flex; flex-direction:column; gap:4px;">`;
        listStats.forEach(st => {
            inputHtml += `<div style="display:flex; gap:4px; align-items:center;">
                Nom : <input type="text" class="cmb-name" value="${st.name}" style="width:90px;">
                Valeur : <input type="text" class="cmb-val" value="${st.val}" style="width:60px;">
                <button type="button" onclick="this.parentNode.remove()" style="padding:2px 4px; background:#d32f2f; color:#fff;">✕</button>
            </div>`;
        });
        inputHtml += `</div><button type="button" onclick="let div=document.createElement('div'); div.style.display='flex'; div.style.gap='4px'; div.innerHTML='Nom : <input type=text class=cmb-name value=\\'Stat\\' style=\\'width:90px;\\'> Valeur : <input type=text class=cmb-val value=\\'0\\' style=\\'width:60px;\\'> <button type=button onclick=this.parentNode.remove() style=\\'padding:2px 4px; background:#d32f2f; color:#fff;\\'>✕</button>'; this.previousElementSibling.appendChild(div);" style="font-size:11px; margin-top:4px; width:fit-content;">+ Ajouter une Statistique</button>`;
    }
    else if(type === 'zoom') {
        inputHtml = `<textarea class="field-val" rows="3" placeholder="Ex:\nBureau | Tiroir secret\nCheminée | Passage secret">${value || ''}</textarea>`;
    }
    else if(type === 'atmosphere') {
        let atVal = value || { current:'Jour', list: [{mode:'Jour', desc:''}, {mode:'Nuit', desc:''}, {mode:'Brume', desc:''}] };
        inputHtml = `<div class="sub-atmosphere-builder" style="display:flex; flex-direction:column; gap:5px;">
            <input type="hidden" class="atm-current-hidden" value="${atVal.current}">
            <span style="font-size:11px; font-weight:bold;">Liste des Atmosphères Possibles :</span>`;
        atVal.list.forEach(item => {
            inputHtml += `<div style="display:flex; flex-direction:column; gap:2px; background:rgba(0,0,0,0.03); padding:4px; border-radius:4px;">
                <div style="display:flex; justify-content:space-between; align-items:center;">
                    Type : <input type="text" class="atm-mode-name" value="${item.mode}" style="width:120px; font-weight:bold;">
                    <button type="button" onclick="this.parentNode.parentNode.remove()" style="padding:2px 4px; background:#d32f2f; color:#fff; font-size:10px;">✕</button>
                </div>
                <input type="text" class="atm-mode-desc" placeholder="Description..." value="${item.desc}">
            </div>`;
        });
        inputHtml += `</div><button type="button" onclick="let d=document.createElement('div'); d.style.display='flex'; d.style.flexDirection='column'; d.style.gap='2px'; d.style.background='rgba(0,0,0,0.03)'; d.style.padding='4px'; d.innerHTML='<div style=\\'display:flex; justify-content:space-between;\\'>Nom: <input type=text class=atm-mode-name value=\\'Nouvelle Ambiance\\' style=\\'width:120px;\\'> <button type=button onclick=this.parentNode.parentNode.remove() style=\\'background:#d32f2f; color:#fff; font-size:10px; padding:2px 4px;\\'>✕</button></div><input type=text class=atm-mode-desc placeholder=\\'Description...\\'>'; this.previousElementSibling.appendChild(d);" style="font-size:11px; margin-top:4px; width:fit-content;">+ Ajouter une Atmosphère</button>`;
    }
    else if(type === 'ecosystem') {
        let formD = config.dice || '1d6';
        let ecoList = Array.isArray(value) ? value : [{dice:'1', res:''}, {dice:'2', res:''}, {dice:'3', res:''}];
        inputHtml = `<div style="font-size:11px; margin-bottom:4px;">Dé de table (ex: 1d6, 1d20) : <input type="text" class="sub-cfg-dice" value="${formD}" style="width:60px;"></div>`;
        inputHtml += `<div class="sub-eco-builder" style="display:flex; flex-direction:column; gap:4px;">`;
        ecoList.forEach(item => {
            inputHtml += `<div style="display:flex; gap:4px; align-items:center;">
                🎲 Score : <input type="text" class="eco-dice" value="${item.dice}" style="width:60px; font-weight:bold;">
                Résultat : <input type="text" class="eco-res" value="${item.res}" style="flex:1;">
                <button type="button" onclick="this.parentNode.remove()" style="padding:2px 4px; background:#d32f2f; color:#fff;">✕</button>
            </div>`;
        });
        inputHtml += `</div><button type="button" onclick="let dv=document.createElement('div'); dv.style.display='flex'; dv.style.gap='4px'; dv.innerHTML='🎲 Score: <input type=text class=eco-dice value=\\'1\\' style=\\'width:60px;\\'> Résultat : <input type=text class=eco-res style=\\'flex:1;\\'> <button type=button onclick=this.parentNode.remove() style=\\'padding:2px 4px; background:#d32f2f; color:#fff;\\'>✕</button>'; this.previousElementSibling.appendChild(dv);" style="font-size:11px; margin-top:4px; width:fit-content;">+ Ajouter une Ligne</button>`;
    }

    fieldWrapper.innerHTML = labelHtml + inputHtml; container.appendChild(fieldWrapper);
}

function resizeTableGridForm(inputEl) {
    let parentGroup = inputEl.closest('.form-group');
    let r = parseInt(parentGroup.querySelector('.sub-cfg-rows').value) || 1;
    let c = parseInt(parentGroup.querySelector('.sub-cfg-cols').value) || 1;
    let table = parentGroup.querySelector('.form-builder-table');
    
    let html = '';
    for(let i=0; i<r; i++) {
        html += '<tr>';
        for(let j=0; j<c; j++) {
            let existingRow = table.rows[i];
            let existingVal = (existingRow && existingRow.cells[j] && existingRow.cells[j].querySelector('input')) ? existingRow.cells[j].querySelector('input').value : '';
            html += `<td><input type="text" class="table-cell-val" value="${existingVal}" style="padding:2px; font-size:11px;"></td>`;
        }
        html += '</tr>';
    }
    table.innerHTML = html;
}

function moveBubbleForm(btn, dir) { const group = btn.closest('.form-group'); if(dir === -1 && group.previousElementSibling) group.parentNode.insertBefore(group, group.previousElementSibling); if(dir === 1 && group.nextElementSibling) group.parentNode.insertBefore(group, group.nextElementSibling); }

function setCardEditVisualMode(inEdit) { 
    cardInEditMode = inEdit; 
    document.getElementById('cardViewActionBtn').innerText = inEdit ? "Sauvegarder" : "Modifier / Éditer"; 
    document.getElementById('cardEditForm').style.display = inEdit ? "flex" : "none"; 
    document.getElementById('cardConsultationView').style.display = inEdit ? "none" : "block"; 
    document.getElementById('hideEmptyToggleArea').style.display = inEdit ? "none" : "block"; 
}

function toggleCardEditMode() {
    if(!cardInEditMode) {
        let cl = appData.classeurs.find(c => c.id === appData.activeClasseurId); let card = cl.cards.find(c => c.id === currentEditingCardId);
        let select = document.getElementById('cardFormTemplate'); select.innerHTML = '<option value="custom">-- Garder et modifier la structure actuelle --</option>';
        appData.templates.forEach(t => select.innerHTML += `<option value="${t.id}">${t.name}</option>`);
        
        document.getElementById('cardFormName').value = card.name; document.getElementById('cardFormColor').value = card.color || '#5d4037';
        
        let netTags = card.tags.filter(t => t.toLowerCase() !== card.name.toLowerCase());
        document.getElementById('cardFormTags').value = netTags.join(', ');
        renderImageThumbnails(uploadedImagesCache, 'cardFormImageThumbs');
        
        let container = document.getElementById('dynamicFieldsContainer'); container.innerHTML = '';
        card.fieldsData.forEach(fd => { addDynamicFieldToForm(fd.name, fd.type, fd.config || {}, fd.value); }); setCardEditVisualMode(true);
    } else { saveCardForm(); }
}

function saveCardForm() {
    let name = document.getElementById('cardFormName').value.trim(); if(!name) return alert("Le nom est obligatoire");
    let cl = appData.classeurs.find(c => c.id === appData.activeClasseurId);
    let fieldsData = [];
    
    document.querySelectorAll('#dynamicFieldsContainer .form-group').forEach(group => {
        let fName = group.querySelector('.field-label-input').value.trim() || 'Champ Sans Nom'; let fType = group.getAttribute('data-type');
        let config = JSON.parse(group.getAttribute('data-config') || '{}');
        let finalValue = '';
        
        if(fType === 'text' || fType === 'textarea' || fType === 'bulletlist' || fType === 'relation' || fType === 'reputation' || fType === 'postit' || fType === 'todo' || fType === 'media' || fType === 'zoom' || fType === 'replica' || fType === 'rules') { 
            finalValue = group.querySelector('.field-val').value; 
        }
        else if(fType === 'checkboxes') { 
            config.prefix = group.querySelector('.sub-cfg-prefix').value.trim() || 'Case';
            config.count = parseInt(group.querySelector('.sub-cfg-count').value) || 4;
            finalValue = []; 
            group.querySelectorAll('.field-sub-check').forEach(c => finalValue.push(c.checked));
            while(finalValue.length < config.count) finalValue.push(false);
            if(finalValue.length > config.count) finalValue = finalValue.slice(0, config.count);
        }
        else if(fType === 'table') {
            config.rows = parseInt(group.querySelector('.sub-cfg-rows').value) || 2;
            config.cols = parseInt(group.querySelector('.sub-cfg-cols').value) || 2;
            finalValue = [];
            group.querySelectorAll('.form-builder-table tr').forEach(tr => { let rowCells = []; tr.querySelectorAll('.table-cell-val').forEach(input => rowCells.push(input.value)); finalValue.push(rowCells); });
        }
        else if(fType === 'counter') {
            config.max = parseInt(group.querySelector('.sub-cfg-max').value) || 20;
            finalValue = parseInt(group.querySelector('.field-val').value) || 0;
        }
        else if(fType === 'select') {
            config.options = group.querySelector('.sub-cfg-options').value;
            finalValue = group.querySelector('.field-val').value;
        }
        else if(fType === 'dice') {
            config.formula = group.querySelector('.sub-cfg-formula').value || '1d20';
            config.mapping = group.querySelector('.sub-cfg-mapping').value || '';
            finalValue = group.querySelector('.field-val').value;
        }
        else if(fType === 'sensoriel') {
            config.categories = group.querySelector('.sub-cfg-categories').value || '👁️ Visuel,👂 Sonore,👃 Odorat,🌡️ Ambiance';
            finalValue = {};
            group.querySelectorAll('.sens-custom-input').forEach(inp => {
                let cName = inp.getAttribute('data-cat'); finalValue[cName] = inp.value;
            });
        }
        else if(fType === 'status') {
            config.options = group.querySelector('.sub-cfg-options').value;
            finalValue = []; group.querySelectorAll('.badge-toggle.active').forEach(b => finalValue.push(b.innerText));
        }
        else if(fType === 'combat') {
            finalValue = [];
            group.querySelectorAll('.sub-combat-builder div').forEach(div => {
                let n = div.querySelector('.cmb-name').value; let v = div.querySelector('.cmb-val').value;
                finalValue.push({name: n, val: v});
            });
        }
        else if(fType === 'clock') {
            let cVal = parseInt(group.querySelector('.field-val-clock-segs').value) || 0;
            let texts = [
                group.querySelector('.clk-txt-0').value, group.querySelector('.clk-txt-1').value,
                group.querySelector('.clk-txt-2').value, group.querySelector('.clk-txt-3').value,
                group.querySelector('.clk-txt-4').value, group.querySelector('.clk-txt-5').value
            ];
            finalValue = { segmentsCochés: cVal, texts: texts };
        }
        else if(fType === 'atmosphere') {
            let curr = group.querySelector('.atm-current-hidden').value || 'Jour';
            let list = [];
            group.querySelectorAll('.sub-atmosphere-builder > div').forEach(div => {
                list.push({ mode: div.querySelector('.atm-mode-name').value, desc: div.querySelector('.atm-mode-desc').value });
            });
            if(list.length === 0) list = [{mode:'Jour', desc:''}];
            finalValue = { current: curr, list: list };
        }
        else if(fType === 'ecosystem') {
            config.dice = group.querySelector('.sub-cfg-dice').value || '1d6';
            finalValue = [];
            group.querySelectorAll('.sub-eco-builder div').forEach(div => {
                finalValue.push({ dice: div.querySelector('.eco-dice').value, res: div.querySelector('.eco-res').value });
            });
        }

        fieldsData.push({ name: fName, type: fType, value: finalValue, config });
    });
    
    let tags = document.getElementById('cardFormTags').value.split(',').map(t=>t.trim()).filter(t=>t); let color = document.getElementById('cardFormColor').value;
    if(!tags.some(t => t.toLowerCase() === name.toLowerCase())) { tags.unshift(name); }
    
    if(!currentEditingCardId) {
        let newCard = { id:"card_"+Date.now(), name, color, tags, images:uploadedImagesCache, fieldsData };
        cl.cards.push(newCard); currentEditingCardId = newCard.id;
    } else { 
        let card = cl.cards.find(c => c.id === currentEditingCardId);
        card.name = name; card.color = color; card.tags = tags; card.fieldsData = fieldsData; card.images = uploadedImagesCache;
    }
    saveData(); renderCardsIndex(); updateWikiView(cl.notes); viewCardDirectly(currentEditingCardId);
}

function makeInterCardLinks(text) {
    if(!text) return '';
    let cl = appData.classeurs.find(c => c.id === appData.activeClasseurId); if(!cl) return text;
    let secureHtml = String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\n/g, '<br>');
    let sortedCards = [...cl.cards].sort((a,b) => b.name.length - a.name.length);
    sortedCards.forEach(card => {
        if(card.id === currentEditingCardId) return;
        card.tags.forEach(tag => {
            let LoganEsc = tag.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
            let regex = new RegExp(`\\b(${LoganEsc})\\b`, 'gi');
            secureHtml = secureHtml.replace(regex, `<span class="wiki-link" style="color:var(--accent-color); font-weight:bold; border-bottom:1px dashed;" onclick="viewCardDirectly('${card.id}')">$1</span>`);
        });
    });
    return secureHtml;
}

function runInteractiveDice(btn, formula, mappingStr) {
    let log = btn.nextElementSibling; let CleanForm = formula.trim().toLowerCase();
    let match = CleanForm.match(/^(\d+)d(\d+)([\+\-]\d+)?$/i);
    let textLabel = btn.getAttribute('data-label') || ''; let labelMod = 0;
    let labelMatch = textLabel.match(/([\+\-]\d+)/); if(labelMatch) { labelMod = parseInt(labelMatch[1]); }
    if(!match) { log.style.display="block"; log.innerText = "Format de dé invalide (ex: 1d20)."; return; }
    
    let nb = parseInt(match[1]); let faces = parseInt(match[2]); 
    let formulaMod = match[3] ? parseInt(match[3]) : 0;
    let totalMod = formulaMod + labelMod; let rolls = []; let sumRolls = 0;
    
    for(let i=0; i<nb; i++) { 
        let r = Math.floor(Math.random() * faces) + 1; rolls.push(r); sumRolls += r; 
    }
    let finalResult = sumRolls + totalMod; 
    let phraseNarrative = "";
    if(mappingStr && mappingStr.trim() !== "") {
        let parts = mappingStr.split(',');
        parts.forEach(p => {
            let sub = p.split(':');
            if(sub[0] && sub[1] && parseInt(sub[0].trim()) === finalResult) {
                phraseNarrative = `<br><span style="color:#ff007f; font-weight:bold;">💬 ${sub[1].trim()}</span>`;
            }
        });
    }
    log.style.display = "block";
    log.innerHTML = `🎲 <b>Lancer [${formula} ${textLabel}]</b><br>Détail : (${rolls.join(' + ')}) ${totalMod >= 0 ? '+' : ''}${totalMod} = <b style="font-size:14px; color:#fff;">Total : ${finalResult}</b>${phraseNarrative}`;
}

function changeInteractiveCounter(btn, diff, cardId, fieldIndex) {
    let cl = appData.classeurs.find(c => c.id === appData.activeClasseurId); let card = cl.cards.find(c => c.id === cardId);
    let f = card.fieldsData[fieldIndex]; let maxCap = (f.config && f.config.max !== undefined) ? f.config.max : 20;
    let nVal = (parseInt(f.value) || 0) + diff;
    if(nVal < 0) nVal = 0; if(nVal > maxCap) nVal = maxCap; f.value = nVal; saveData();
    let parent = btn.closest('.form-group');
    parent.querySelector('.jauge-barre').style.width = `${(nVal / maxCap) * 100}%`;
    parent.querySelector('.jauge-texte').innerText = `${nVal} / ${maxCap}`;
}

function changeInteractiveCheckboxDirectly(cardId, fieldIndex, subIdx, checked) {
    let cl = appData.classeurs.find(c => c.id === appData.activeClasseurId); let card = cl.cards.find(c => c.id === cardId);
    card.fieldsData[fieldIndex].value[subIdx] = checked; saveData();
}

function toggleInteractiveStatus(btn, cardId, fieldIndex, badge) {
    let cl = appData.classeurs.find(c => c.id === appData.activeClasseurId); let card = cl.cards.find(c => c.id === cardId);
    let f = card.fieldsData[fieldIndex]; if(!Array.isArray(f.value)) f.value = [];
    if(f.value.includes(badge)) { f.value = f.value.filter(b => b !== badge); btn.classList.remove('active'); }
    else { f.value.push(badge); btn.classList.add('active'); }
    saveData();
}

function updateInteractiveReputation(val, cardId, fieldIndex, spanEl) {
    let cl = appData.classeurs.find(c => c.id === appData.activeClasseurId); let card = cl.cards.find(c => c.id === cardId);
    card.fieldsData[fieldIndex].value = parseInt(val); saveData(); spanEl.innerText = val;
}

function savePostitDirectlyInConsultation(textarea, cardId, fieldIndex) {
    let cl = appData.classeurs.find(c => c.id === appData.activeClasseurId); let card = cl.cards.find(c => c.id === cardId);
    card.fieldsData[fieldIndex].value = textarea.value; saveData();
}

function toggleTodoRowDirectly(cardId, fieldIndex, lineIdx, checked) {
    let cl = appData.classeurs.find(c => c.id === appData.activeClasseurId); let card = cl.cards.find(c => c.id === cardId);
    let f = card.fieldsData[fieldIndex]; let lines = f.value.split('\n'); let cleanLines = lines.filter(l => l.trim() || l === '');
    let targetLine = cleanLines[lineIdx].replace(/^\[[ xX]\]\s*/, '');
    cleanLines[lineIdx] = checked ? `[x] ${targetLine}` : `[ ] ${targetLine}`; f.value = cleanLines.join('\n'); saveData();
}

function advanceClockDirectly(cardId, fieldIndex, container) {
    let cl = appData.classeurs.find(c => c.id === appData.activeClasseurId); let card = cl.cards.find(c => c.id === cardId);
    let f = card.fieldsData[fieldIndex]; let cur = parseInt(f.value.segmentsCochés) || 0;
    cur = (cur + 1) > 6 ? 0 : (cur + 1); f.value.segmentsCochés = cur; saveData();
    
    let svg = container.querySelector('.horloge-svg'); let paths = svg.querySelectorAll('path');
    paths.forEach((p, idx) => { p.setAttribute('fill', idx < cur ? '#f44336' : 'rgba(0,0,0,0.1)'); });
    container.querySelector('.clk-status-txt').innerText = `⚠️ Progression : ${cur} / 6`;
    
    let secretLog = container.querySelector('.clk-secret-narrative');
    if(cur > 0 && f.value.texts && f.value.texts[cur - 1]) {
        secretLog.style.display = "block"; secretLog.innerHTML = `📢 <b>Événement déclenché (${getClockLabelText(cur)}) :</b> <br>${makeInterCardLinks(f.value.texts[cur - 1])}`;
    } else { secretLog.style.display = "none"; }
}

function getClockLabelText(idx) { return ["3h", "6h", "9h", "10h", "11h", "12h"][idx - 1] || ''; }

function changeAtmosphereView(select, cardId, fieldIndex) {
    let cl = appData.classeurs.find(c => c.id === appData.activeClasseurId); let card = cl.cards.find(c => c.id === cardId);
    let f = card.fieldsData[fieldIndex]; f.value.current = select.value; saveData();
    let container = select.closest('.form-group'); let matched = f.value.list.find(l => l.mode === select.value);
    container.querySelector('.atm-text-render').innerHTML = `<i>Description :</i> ` + makeInterCardLinks(matched ? matched.desc : 'Aucune description.');
}

function changeEcosystemDiceDirectly(input, cardId, fieldIndex) {
    let cl = appData.classeurs.find(c => c.id === appData.activeClasseurId); let card = cl.cards.find(c => c.id === cardId);
    card.fieldsData[fieldIndex].config.dice = input.value.trim() || '1d6'; saveData();
}

function changeEcosystemModifierDirectly(cardId, fieldIndex, diff, inputElement) {
    let cl = appData.classeurs.find(c => c.id === appData.activeClasseurId); let card = cl.cards.find(c => c.id === cardId);
    let f = card.fieldsData[fieldIndex]; if (f.config.modifier === undefined) f.config.modifier = 0;
    f.config.modifier += diff; inputElement.value = (f.config.modifier >= 0 ? "+" : "") + f.config.modifier; saveData();
}

function updateEcosystemModifierInputDirectly(input, cardId, fieldIndex) {
    let cl = appData.classeurs.find(c => c.id === appData.activeClasseurId); let card = cl.cards.find(c => c.id === cardId);
    card.fieldsData[fieldIndex].config.modifier = parseInt(input.value) || 0; saveData();
}

function rollEcosystemTable(btn, fieldIndex, cardId) {
    let cl = appData.classeurs.find(c => c.id === appData.activeClasseurId); let card = cl.cards.find(c => c.id === cardId);
    let f = card.fieldsData[fieldIndex]; if(!f.value || f.value.length === 0) return;
    let formulaDice = f.config.dice || '1d6'; let modifier = f.config.modifier || 0;
    let cleanForm = formulaDice.trim().toLowerCase(); let match = cleanForm.match(/^(\d+)d(\d+)([\+\-]\d+)?$/i);
    let rolledScore = 0; let baseDetails = "";
    
    if (match) {
        let nb = parseInt(match[1]); let faces = parseInt(match[2]); let formulaMod = match[3] ? parseInt(match[3]) : 0;
        let subTotal = 0; let rolls = [];
        for(let i=0; i<nb; i++) {
            let r = Math.floor(Math.random() * faces) + 1; rolls.push(r); subTotal += r;
        }
        rolledScore = subTotal + formulaMod + modifier;
        baseDetails = `(${rolls.join('+')})${formulaMod>=0?'+':''}${formulaMod}${modifier>=0?'+':''}${modifier} = ${rolledScore}`;
    } else { rolledScore = Math.floor(Math.random() * f.value.length) + 1; baseDetails = `Résultat : ${rolledScore}`; }
    
    let matchedResult = f.value.find(item => {
        let dRange = item.dice.trim();
        if (dRange.includes('-')) {
            let parts = dRange.split('-'); return rolledScore >= parseInt(parts[0]) && rolledScore <= parseInt(parts[1]);
        } else { return parseInt(dRange) === rolledScore; }
    });
    
    if (!matchedResult) {
        if (rolledScore < 1 && f.value.length > 0) matchedResult = f.value[0];
        else if (rolledScore > f.value.length && f.value.length > 0) matchedResult = f.value[f.value.length - 1];
    }
    
    let finalOutput = matchedResult ? matchedResult.res : "Aucune rencontre correspondante à ce score.";
    let labelDice = matchedResult ? `Tranche [${matchedResult.dice}]` : `Score ${rolledScore}`;
    let log = btn.parentNode.querySelector('.dice-log'); log.style.display = "block";
    log.innerHTML = `🎲 <b>Table (${formulaDice}) • ${baseDetails}</b><br>➔ <b>${labelDice} :</b> ${makeInterCardLinks(finalOutput)}`;
}

function changeBubbleCheckboxCountDirectly(input, cardId, fieldIndex) {
    let cl = appData.classeurs.find(c => c.id === appData.activeClasseurId); let card = cl.cards.find(c => c.id === cardId);
    let f = card.fieldsData[fieldIndex]; let newCount = parseInt(input.value) || 1; if(newCount < 1) newCount = 1;
    while(f.value.length < newCount) f.value.push(false);
    if(f.value.length > newCount) f.value = f.value.slice(0, newCount); saveData();
    let parent = input.closest('.checkbox-line'); let pfx = f.config ? f.config.prefix : 'Case'; let container = parent.parentNode;
    let html = `<strong>${pfx} : </strong> <input type="number" value="${newCount}" style="width:50px; display:inline; padding:2px;" onchange="changeBubbleCheckboxCountDirectly(this, '${cardId}', ${fieldIndex})"> `;
    f.value.forEach((v, i) => { html += `<label><input type="checkbox" ${v?'checked':''} onchange="changeInteractiveCheckboxDirectly('${cardId}', ${fieldIndex}, ${i}, this.checked)"> #${i+1}</label> `; });
    container.innerHTML = html;
}

function setupCardConsultationView(card) {
    let container = document.getElementById('cardConsultationData'); container.innerHTML = '';
    renderImageThumbnails(card.images || [], 'cardConsultationImages');
    
    card.fieldsData.forEach((f, idx) => {
        let bubbleBlock = document.createElement('div'); bubbleBlock.className = "form-group"; 
        let hasContent = false; let contentHtml = '';
        
        if(f.type === 'text' || f.type === 'textarea' || f.type === 'rules' || f.type === 'replica') { 
            if(f.value && String(f.value).trim()) { 
                hasContent = true; 
                contentHtml = f.type === 'replica' ? `<div class="replica-box">${makeInterCardLinks(f.value)}</div>` : `<p>${makeInterCardLinks(f.value)}</p>`; 
            } 
        }
        else if(f.type === 'postit') {
            hasContent = true; 
            contentHtml = `<textarea style="background:#fff9c4; color:#212121; padding:8px; border-radius:4px; border-left:5px solid #fbc02d; font-family:sans-serif; width:100%;" rows="3" oninput="savePostitDirectlyInConsultation(this, '${card.id}', ${idx})">${f.value || ''}</textarea>`;
        }
        else if(f.type === 'bulletlist') { 
            if(f.value && String(f.value).trim()) { 
                hasContent = true; let lines = f.value.split('\n').filter(p=>p.trim()); 
                contentHtml = `<ul class="wiki-list">${lines.map(p=>`<li>${makeInterCardLinks(p)}</li>`).join('')}</ul>`;
            } 
        }
        else if(f.type === 'todo') {
            if(f.value && String(f.value).trim()) {
                hasContent = true; let lines = f.value.split('\n').filter(p => p.trim() || p === '');
                contentHtml = `<ul class="wiki-list" style="list-style:none; padding-left:5px;">`;
                lines.forEach((l, lIdx) => {
                    let isChecked = l.startsWith('[x]') || l.startsWith('[X]'); let cleanText = l.replace(/^\[[ xX]\]\s*/, '');
                    contentHtml += `<li style="margin-bottom:4px;"><label style="display:inline-flex; align-items:center; gap:6px; font-size:13px; font-weight:normal; cursor:pointer;"><input type="checkbox" ${isChecked ? 'checked' : ''} onchange="toggleTodoRowDirectly('${card.id}', ${idx}, ${lIdx}, this.checked)" style="width:auto;"> ${makeInterCardLinks(cleanText)}</label></li>`;
                });
                contentHtml += `</ul>`;
            }
        }
        else if(f.type === 'media') {
            if(f.value && String(f.value).trim()) {
                hasContent = true; let items = f.value.split('\n').filter(p=>p.trim());
                contentHtml = `<div style="display:flex; flex-direction:column; gap:4px;">`;
                items.forEach(it => { contentHtml += `<a href="${it}" target="_blank" style="font-size:12px; color:var(--accent-color); font-weight:bold;">📂 Lien Annexé : ${it}</a>`; });
                contentHtml += `</div>`;
            }
        }
        else if(f.type === 'checkboxes') { 
            hasContent = true; let pfx = f.config ? f.config.prefix : 'Case'; 
            contentHtml = `<div class="checkbox-line"><strong>${pfx} : </strong> <input type="number" value="${f.value ? f.value.length : 4}" style="width:50px; display:inline; padding:2px;" onchange="changeBubbleCheckboxCountDirectly(this, '${card.id}', ${idx})"> `; 
            if(f.value && f.value.length) { f.value.forEach((v, i) => contentHtml += `<label><input type="checkbox" ${v?'checked':''} onchange="changeInteractiveCheckboxDirectly('${card.id}', ${idx}, ${i}, this.checked)"> #${i+1}</label>`); } 
            contentHtml += `</div>`; 
        }
        else if(f.type === 'table') {
            hasContent = f.value && f.value.some(row => row.some(cell => cell && cell.trim())); contentHtml = `<table>`;
            if(f.value) { f.value.forEach(row => { contentHtml += `<tr>`; row.forEach(cell => contentHtml += `<td>${makeInterCardLinks(cell)}</td>`); contentHtml += `</tr>`; }); } contentHtml += `</table>`;
        }
        else if(f.type === 'counter') {
            hasContent = true; let maxCap = (f.config && f.config.max !== undefined) ? f.config.max : 20; let pct = ((parseInt(f.value)||0) / maxCap) * 100;
            contentHtml = `<div style="display:flex; gap:10px; align-items:center;">
                <button onclick="changeInteractiveCounter(this, -1, '${card.id}', ${idx})">-1</button>
                <div class="jauge-container"><div class="jauge-barre" style="width:${pct}%;"></div><div class="jauge-texte">${f.value} / ${maxCap}</div></div>
                <button onclick="changeInteractiveCounter(this, 1, '${card.id}', ${idx})">+1</button>
            </div>`;
        }
        else if(f.type === 'select') { 
            hasContent = true; let availableOpts = f.config && f.config.options ? f.config.options.split(',').map(o=>o.trim()) : [f.value];
            contentHtml = `<div style="display:flex; gap:6px; align-items:center;"><b>Statut :</b> <select onchange="let cl=appData.classeurs.find(c=>c.id===appData.activeClasseurId); cl.cards.find(c=>c.id==='${card.id}').fieldsData[${idx}].value=this.value; saveData();" style="width:auto; padding:2px 4px;">`;
            availableOpts.forEach(opt => { contentHtml += `<option value="${opt}" ${f.value === opt ? 'selected' : ''}>${opt}</option>`; });
            contentHtml += `</select></div>`; 
        }
        else if(f.type === 'dice') {
            hasContent = true;
            contentHtml = `<div style="display:flex; flex-direction:column; gap:4px; align-items:flex-start;">
                <button style="background:var(--accent-color); color:#fff;" data-label="${f.value || ''}" onclick="runInteractiveDice(this, '${f.config.formula || '1d20'}', '${f.config.mapping || ''}')">🎲 Lancer ${f.config.formula || '1d20'} ${f.value ? '['+f.value+']' : ''}</button>
                <div class="dice-log"></div>
            </div>`;
        }
        else if(f.type === 'relation') {
            if(f.value && String(f.value).trim()) {
                hasContent = true; let lines = f.value.split('\n').filter(p=>p.trim()); contentHtml = `<div style="display:flex; flex-direction:column; gap:4px;">`;
                lines.forEach(l => {
                    let p = l.split('|'); let target = p[0] ? p[0].replace('Fiche:','').trim() : 'Fiche Inconnue'; let rel = p[1] ? p[1].replace('Relation:','').trim() : 'Lien';
                    contentHtml += `<div style="font-size:12px;">🔗 <b>${makeInterCardLinks(target)}</b> ➔ Relation : <span style="font-style:italic;">[${rel}]</span></div>`;
                });
                contentHtml += `</div>`;
            }
        }
        else if(f.type === 'zoom') {
            if(f.value && String(f.value).trim()) {
                hasContent = true; let lines = f.value.split('\n').filter(p=>p.trim()); contentHtml = `<div style="display:flex; flex-direction:column; gap:4px;">`;
                lines.forEach(l => {
                    let p = l.split('|'); let pt = p[0]?p[0].trim():'Point'; let ds = p[1]?p[1].trim():'';
                    contentHtml += `<div style="font-size:12px; background:rgba(0,0,0,0.02); padding:4px; border-radius:4px;">🔎 <b>${makeInterCardLinks(pt)}</b> : ${makeInterCardLinks(ds)}</div>`;
                });
                contentHtml += `</div>`;
            }
        }
        else if(f.type === 'sensoriel') {
            let sVal = f.value || {}; 
            let catsStr = f.config && f.config.categories ? f.config.categories : '👁️ Visuel,👂 Sonore,👃 Odorat,🌡️ Ambiance';
            let catsArr = catsStr.split(',').map(c => c.trim()).filter(c => c);
            hasContent = catsArr.some(c => sVal[c] && sVal[c].trim());
            contentHtml = `<div class="sensoriel-grid">`;
            catsArr.forEach(cat => {
                contentHtml += `<div class="sensoriel-item"><b>${cat} :</b> ${makeInterCardLinks(sVal[cat] || '-')}</div>`;
            });
            contentHtml += `</div>`;
        }
        else if(f.type === 'reputation') {
            hasContent = true; let currentRep = parseInt(f.value) || 0;
            contentHtml = `<div style="display:flex; flex-direction:column; gap:2px;">
                <div style="background:rgba(0,0,0,0.1); height:10px; border-radius:5px; position:relative; margin-top:8px;">
                    <div style="position:absolute; width:12px; height:12px; background:#e91e63; border-radius:50%; top:-1px; left:calc(${(currentRep + 100) / 2}% - 6px);"></div>
                </div>
                <div style="text-align:center; font-weight:bold; font-size:12px; margin-top:6px; display:flex; flex-direction:column; gap:4px; align-items:center;">
                    <span>Score : <strong class="rep-indicator-txt">${currentRep}</strong></span>
                    <input type="range" min="-100" max="100" value="${currentRep}" style="width:100%;" oninput="updateInteractiveReputation(this.value, '${card.id}', ${idx}, this.parentNode.querySelector('.rep-indicator-txt'))">
                </div>
            </div>`;
        }
        else if(f.type === 'clock') {
            hasContent = true; let segCochés = (f.value && f.value.segmentsCochés !== undefined) ? parseInt(f.value.segmentsCochés) : 0; let texts = (f.value && f.value.texts) ? f.value.texts : ["", "", "", "", "", ""];
            contentHtml = `<div style="display:flex; gap:15px; align-items:center;" class="clock-interactive-wrapper">
                <svg class="horloge-svg" viewBox="0 0 100 100" onclick="advanceClockDirectly('${card.id}', ${idx}, this.closest('.form-group'))">
                    <circle cx="50" cy="50" r="45" fill="none" stroke="var(--border-color)" stroke-width="3"/>`;
            
            let angles = [0, 90, 180, 270, 300, 330, 360]; 
            for(let i=0; i<6; i++) {
                let angleStart = (angles[i] - 90) * Math.PI / 180; let angleEnd = (angles[i+1] - 90) * Math.PI / 180;
                let x1 = 50 + 45 * Math.cos(angleStart); let y1 = 50 + 45 * Math.sin(angleStart);
                let x2 = 50 + 45 * Math.cos(angleEnd); let y2 = 50 + 45 * Math.sin(angleEnd);
                let fill = i < segCochés ? '#f44336' : 'rgba(0,0,0,0.1)';
                contentHtml += `<path d="M50,50 L${x1},${y1} A45,45 0 0,1 ${x2},${y2} Z" fill="${fill}" stroke="var(--border-color)" stroke-width="1.5" />`;
            }
            
            let hasSecretActive = (segCochés > 0 && texts[segCochés - 1]);
            contentHtml += `</svg> 
                <div style="display:flex; flex-direction:column; gap:2px;">
                    <span class="clk-status-txt" style="font-size:12px; font-weight:bold;">⚠️ Progression : ${segCochés} / 6</span>
                    <button type="button" onclick="advanceClockDirectly('${card.id}', ${idx}, this.closest('.form-group'))" style="font-size:11px; padding:3px 6px;">⚡ Avancer</button>
                </div>
            </div>
            <div class="clk-secret-narrative dice-log" style="${hasSecretActive ? 'display:block;' : 'display:none;'} background:#420000; color:#ffb3b3; border-left:3px solid #ff3333;">
                ${hasSecretActive ? `📢 <b>Déclenchement (${getClockLabelText(segCochés)}) :</b> <br>${makeInterCardLinks(texts[segCochés - 1])}` : ''}
            </div>`;
        }
        else if(f.type === 'status') {
            hasContent = true; let activeBadges = Array.isArray(f.value) ? f.value : [];
            let allowedOpts = f.config && f.config.options ? f.config.options.split(',').map(s=>s.trim()).filter(s=>s) : ["Empoisonné", "Invisible", "Assommé"];
            contentHtml = `<div class="badge-grid">`;
            allowedOpts.forEach(st => {
                let active = activeBadges.includes(st) ? 'active' : '';
                contentHtml += `<button type="button" class="badge-toggle ${active}" onclick="toggleInteractiveStatus(this, '${card.id}', ${idx}, '${st}')">${st}</button>`;
            });
            contentHtml += `</div>`;
        }
        else if(f.type === 'combat') {
            hasContent = true; let listStats = Array.isArray(f.value) ? f.value : [];
            contentHtml = `<div style="display:flex; flex-wrap:wrap; gap:8px; background:rgba(0,0,0,0.04); padding:8px; border-radius:6px; justify-content:space-around;">`;
            listStats.forEach(st => { contentHtml += `<div style="text-align:center; min-width:55px;"><span style="font-size:10px; font-weight:bold; opacity:0.7;">${st.name}</span><br><b style="font-size:15px;">${st.val}</b></div>`; });
            contentHtml += `</div>`;
        }
        else if(f.type === 'ecosystem') {
            hasContent = Array.isArray(f.value) && f.value.length > 0;
            let formulaD = f.config && f.config.dice ? f.config.dice : '1d6';
            let currentMod = f.config.modifier !== undefined ? f.config.modifier : 0;
            let modStr = (currentMod >= 0 ? "+" : "") + currentMod;
            
            contentHtml = `<div style="display:flex; flex-direction:column; gap:6px; align-items:flex-start; background:rgba(0,0,0,0.02); padding:8px; border-radius:6px; border:1px solid rgba(0,0,0,0.05); width:100%;">
                <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap; font-size:12px;">
                    <span>🎲 Dé :</span>
                    <input type="text" value="${formulaD}" style="width:55px; padding:2px; text-align:center; font-weight:bold; display:inline;" oninput="changeEcosystemDiceDirectly(this, '${card.id}', ${idx})">
                    <span style="margin-left:5px;">Modificateur :</span>
                    <button type="button" onclick="changeEcosystemModifierDirectly('${card.id}', ${idx}, -1, this.nextElementSibling)" style="padding:1px 6px; font-size:11px;">-</button>
                    <input type="text" value="${modStr}" style="width:40px; padding:2px; text-align:center; font-weight:bold; display:inline;" onchange="updateEcosystemModifierInputDirectly(this, '${card.id}', ${idx})">
                    <button type="button" onclick="changeEcosystemModifierDirectly('${card.id}', ${idx}, 1, this.previousElementSibling)" style="padding:1px 6px; font-size:11px;">+</button>
                </div>
                <button style="background:#3f51b5; color:#fff; font-size:12px; margin-top:4px;" onclick="rollEcosystemTable(this, ${idx}, '${card.id}')">🎲 Générer la Rencontre</button>
                <div class="dice-log" style="background:#1a237e; color:#fff; width:100%;"></div>
            </div>`;
        }
        else if(f.type === 'atmosphere') {
            hasContent = true; let atVal = f.value || { current:'Jour', list:[] };
            contentHtml = `<div style="display:flex; flex-direction:column; gap:4px;">
                <div>🌤️ Ambiance : <select onchange="changeAtmosphereView(this, '${card.id}', ${idx})">`;
            atVal.list.forEach(item => { contentHtml += `<option value="${item.mode}" ${atVal.current === item.mode ? 'selected' : ''}>${item.mode}</option>`; });
            contentHtml += `</select></div>`;
            let currentMatched = atVal.list.find(l => l.mode === atVal.current);
            contentHtml += `<div class="atm-text-render" style="margin-top:4px; font-size:13px; background:rgba(255,255,255,0.3); padding:4px; border-radius:4px;"><i>Description :</i> ${makeInterCardLinks(currentMatched ? currentMatched.desc : 'Aucune description.')}</div>
            </div>`;
        }
        
        bubbleBlock.innerHTML = `<strong style="font-size:12px; border-bottom:1px solid rgba(0,0,0,0.1); padding-bottom:2px; color:var(--accent-color);">${f.name}</strong>` + contentHtml;
        if(!hasContent && hideEmptyFields) bubbleBlock.classList.add('hidden-empty'); container.appendChild(bubbleBlock);
    });
}

function toggleHideEmptyFields(checked) { hideEmptyFields = checked; if(currentEditingCardId) { let cl = appData.classeurs.find(c => c.id === appData.activeClasseurId); setupCardConsultationView(cl.cards.find(c => c.id === currentEditingCardId)); } }
function deleteActiveCard() { if(confirm("Supprimer cette fiche ?")) { let cl = appData.classeurs.find(c => c.id === appData.activeClasseurId); cl.cards = cl.cards.filter(c => c.id !== currentEditingCardId); saveData(); renderCardsIndex(); updateWikiView(cl.notes); closeCardView(); } }
function closeCardView() { 
    document.getElementById('cardView').classList.remove('open'); 
}

function downloadJSON(obj, filename) { 
    let blob = new Blob([JSON.stringify(obj, null, 2)], {type: "application/json"}); 
    let a = document.createElement('a'); 
    a.href = URL.createObjectURL(blob); 
    a.download = filename; 
    a.click(); 
}
function exportAllData() { downloadJSON({ type: 'full_backup', data: appData }, "mj_backup_total.json"); }
function exportClasseurData() { let cl = appData.classeurs.find(c => c.id === appData.activeClasseurId); if(cl) downloadJSON({ type: 'classeur', data: [cl] }, `classeur_${cl.name}.json`); }
function exportSingleCardData() { let cl = appData.classeurs.find(c => c.id === appData.activeClasseurId); let card = cl.cards.find(c => c.id === currentEditingCardId); if(card) downloadJSON({ type: 'cards', data: [card] }, `fiche_${card.name}.json`); }

function importData(e) {
    let file = e.target.files[0]; if(!file) return;
    let reader = new FileReader();
    reader.onload = function(evt) {
        try {
            let parsed = JSON.parse(evt.target.result);
            if (parsed.type === 'full_backup') {
                appData = parsed.data;
            } else if (parsed.type === 'classeur') {
                parsed.data.forEach(cl => appData.classeurs.push(cl));
            } else if (parsed.type === 'templates') {
                parsed.data.forEach(tpl => appData.templates.push(tpl));
            } else if (parsed.type === 'cards') {
                let cl = appData.classeurs.find(c => c.id === appData.activeClasseurId);
                if (cl) {
                    parsed.data.forEach(card => cl.cards.push(card));
                } else {
                    alert("Veuillez sélectionner un classeur actif pour importer des fiches.");
                }
            }
            saveData(); renderClasseursMenu(); renderTemplatesMenu(); loadWorkspace(); alert("Importation réussie !");
        } catch(err) { alert("Format JSON invalide ou corrompu."); }
    };
    reader.readAsText(file);
}
function printWorkspaceText() { let cl = appData.classeurs.find(c => c.id === appData.activeClasseurId); if(!cl) return; let blob = new Blob([`CLASSEUR : ${cl.name}\n\nNOTES :\n${cl.notes}`], {type: "text/plain;charset=utf-8"}); let a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `export_${cl.name}.txt`; a.click(); }

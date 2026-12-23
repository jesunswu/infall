export const panel=`
<header>
 <div><svg class="icon" viewBox="0 0 28 24"><use href="#spin"/></svg><b>INFALL</b></div>
 <div class="switch"><button id="labSolo">Orbit Lab</button><button id="labStory">Custom Flight</button></div>
 <button id="labClose" aria-label="Close orbit settings">×</button>
</header>
<div class="labGrid">
<section class="labLeft">
 <div class="labView">
  <canvas id="labPOV" width="1024" height="576" aria-label="Live ray-traced view, drag to turn"></canvas>
  <div class="labSky"><span id="labLabel">Pilot view</span><button id="labReset">Recenter</button></div>
  <div class="labCaption"><span id="labTime"></span><span id="labX"></span></div>
 </div>
 <div class="labSeek"><button id="labAnimate" aria-label="Scan the orbit">▶</button><input id="labScrub" type="range" min="0" max="1000" value="0" step="any" aria-label="Preview proper time"><select id="labEvents" aria-label="Preview event"></select></div>
 <div class="labGround">
   <canvas id="labMap" aria-label="Orbit in Kerr–Schild coordinates. Drag to orbit, scroll to zoom, double-click to fit."></canvas>
   <div class="labSky"><span>Trajectory · 3D</span><div class="labButtons"><button id="labPlus" aria-label="Zoom in">+</button><button id="labMinus" aria-label="Zoom out">−</button></div></div>
   <div class="labCaption"><span id="labMapKey">Drag to rotate</span><span id="labCycles"></span></div>
 </div>
 <div class="labBottom"><span id="labResult"></span><button id="labReveal">Show prediction</button></div>
</section>
<section class="labRight">
 <div class="labScroll">
  <div class="labRow"><span class="eyebrow">Initial conditions</span><small>4 million M☉ &nbsp; · &nbsp; E = 1</small></div>
  <div class="labRow"><div class="switch grow"><button id="labKerr">Kerr · 0.90</button><button id="labSch">Schwarzschild</button></div>
  <div class="switch"><button id="lab10">10 Rs</button><button id="lab34">34 Rs</button></div></div>
  <div id="labPresets"></div>
  <div class="labLine"><label for="labOmega">Initial speed Ω₀</label><input id="labOmega" type="number" step="any" min="0"><button id="labUnit">°/s</button></div>
  <input type="range" min="0" step="any" id="labOmegaR" aria-label="Initial angular speed">
  <div class="labRow minor"><span id="labBound"></span><select id="labLock" aria-label="Quantity held on inclination change"><option value="delta">Hold Δℓ</option><option value="omega">Hold Ω₀</option><option value="L">Hold ℓ</option></select></div>
  <div class="labLine"><label for="labInc">Inclination i</label><input id="labInc" type="number" min="0" max="180" step="any"><span>°</span></div>
  <input type="range" id="labIncR" min="0" max="180" step=".01" aria-label="Inclination">
  <div class="labRow smallButtons" id="labAngles"></div>
  <div class="labLine"><label for="labW">Entry phase w₀</label><input id="labW" type="number" step="any"><span>rad</span></div>
  <input type="range" id="labWR" min="-3.14159265359" max="3.14159265359" step=".0001" aria-label="Entry phase">
  <div class="labLine"><label for="labL">Angular momentum ℓ</label><input id="labL" type="number" step="any" min="0"><span>GM/c</span></div>
  <div class="labLine"><label for="labDelta">Offset Δℓ</label><input id="labDelta" type="number" step="any"><span></span></div>
  <div class="labRow smallButtons" id="labFine"></div>
  <details id="labAdvanced">
    <summary>Azimuth &amp; local frame</summary>
    <div class="labLine"><label for="labPhi">Azimuth ψ₀</label><input id="labPhi" type="number" step="any"><span>rad</span></div>
    <input type="range" min="-3.14159265359" max="3.14159265359" step=".001" id="labPhiR" aria-label="Initial azimuth">
    <label><input type="checkbox" id="labLatitude"> Preserve latitude &amp; direction when changing i</label>
    <div id="labStats"></div>
    <p>Ω₀ uses the local zero-angular-momentum observer’s proper time. It combines Ωθ and sin θ · Ωφ after frame dragging is removed. The axes of the map use ingoing Kerr–Schild coordinates in GM/c².</p>
  </details>
  <div class="labRow" id="labViewOptions"><select id="labSuit" aria-label="Camera"><option value="original">Clear POV</option><option value="astronaut">Astronaut POV</option></select><select id="labGuide" aria-label="Camera guidance"><option value="flight">Follow flight</option><option value="gyro">Gyro hold</option></select><small>68° fixed</small></div>
  <div id="labChecks"></div>
  <div class="labRow"><input type="text" id="labName" placeholder="Name your flight" maxlength="44" aria-label="Flight name"><button id="labSave">Save</button><select id="labSaved" aria-label="Saved flights"></select></div>
  <div class="labRow smallButtons"><button id="labCopy">Copy JSON</button><button id="labDownload">Export JSON</button><button id="labImport">Import JSON</button><input id="labFile" type="file" hidden accept=".json,application/json"></div>
  <small id="labSavedMsg"></small>
 </div>
 <footer><div role="status" id="labWarn"></div><div class="labRow"><button id="labLaunch" class="action main">Begin flight</button><button id="labDirector" class="action">Director replay</button><button id="labFrom" class="action" hidden>Play from here</button></div></footer>
</section>
</div>`;

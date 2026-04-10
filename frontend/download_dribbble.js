const https = require('https');
const fs = require('fs');

https.get('https://dribbble.com/shots/27076027-Smart-Home-Dashboard', {
  headers: {
    'User-Agent': 'Mozilla/5.0'
  }
}, (res) => {
    let data = '';
    res.on('data', chunk => data += chunk);
    res.on('end', () => {
        const match = data.match(/<meta\s+property="og:image"\s+content="([^"]+)"/);
        if (match && match[1]) {
            console.log('Found image:', match[1]);
            const file = fs.createWriteStream('dribbble.jpg');
            https.get(match[1], (imgRes) => {
                imgRes.pipe(file);
                file.on('finish', () => {
                    file.close();
                    console.log('Image downloaded successfully.');
                });
            });
        } else {
            console.log('Could not find image meta tag');
        }
    });
});
